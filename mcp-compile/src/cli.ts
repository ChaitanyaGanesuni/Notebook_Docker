#!/usr/bin/env node
import http from "node:http";
import { parseArgs } from "node:util";
import { ask } from "./ai/ask.ts";
import { compile, type CompileOptions, type CompileResult } from "./compile.ts";
import { recorder, saveBuild, type Stamped } from "./events.ts";
import { needsCredentials, readProject } from "./generate.ts";
import { CLIENTS, installClient, parseClients } from "./install.ts";
import { type Build, type Inspector, startInspector } from "./inspector/server.ts";
import { openBrowser } from "./open.ts";
import { UserError } from "./types.ts";
import { createReporter, paint, seconds, tile } from "./ui.ts";

const HELP = `mcp-compile: any API's docs in, a tested MCP server out

Usage
  mcp-compile                                 Open a page where you paste a link and watch it build
  mcp-compile <source> [options]              Compile and test a server, and watch it in the browser
  mcp-compile inspect <dir>                   Reopen the inspector for a compiled server
  mcp-compile ask <dir> "<question>"          Let Claude Code answer using only that server
  mcp-compile install <dir> <client>[,...]    Register it with ${CLIENTS.join(", ")}

<source> is a URL or file: OpenAPI 3.x, Swagger 2.0, a Postman collection, or a docs page.

Options
  -o, --out <dir>         Where to write the server (default: ./<service>-mcp-server)
      --name <name>       Service name, used to prefix tools (default: from the docs)
      --goal <text>       What agents will use this for; steers which endpoints become tools
      --max-tools <n>     Most tools to generate (default: 30)
      --include <regex>   Only endpoints matching "METHOD /path tag operationId"
      --exclude <regex>   Skip endpoints matching the same
      --read-only         Only endpoints that can't change anything
      --base-url <url>    Override the API address in the docs
      --install <client>  Register with ${CLIENTS.join(", ")} (comma-separated)
      --model <model>     Claude model to use (default: your Claude Code setting)
      --no-ai             Use the docs' own wording; don't call Claude Code
      --no-routing-check  Skip testing whether Claude picks the right tools
      --no-inspect        Don't start the inspector
      --no-open           Start it, but don't open a browser
      --allow-writes      ask: also allow tools that change data
      --port <n>          Inspector port (default: 6280, or the next free one)
      --force             Replace a server compiled earlier, or an existing client entry
  -h, --help
`;

function parse() {
  try {
    return parseArgs({
      allowPositionals: true,
      allowNegative: true,
      options: {
        out: { type: "string", short: "o" },
        name: { type: "string" },
        goal: { type: "string", default: "" },
        "max-tools": { type: "string", default: "30" },
        include: { type: "string" },
        exclude: { type: "string" },
        "read-only": { type: "boolean", default: false },
        "base-url": { type: "string" },
        install: { type: "string" },
        model: { type: "string" },
        ai: { type: "boolean", default: true },
        "routing-check": { type: "boolean", default: true },
        inspect: { type: "boolean" },
        open: { type: "boolean", default: true },
        "allow-writes": { type: "boolean", default: false },
        port: { type: "string", default: "6280" },
        force: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    throw new UserError(`${(error as Error).message}\nRun mcp-compile --help for usage.`);
  }
}

function regex(flag: string, value: string | undefined): RegExp | undefined {
  try {
    return value === undefined ? undefined : new RegExp(value, "i");
  } catch (error) {
    throw new UserError(`--${flag}: ${(error as Error).message}`);
  }
}

function integer(flag: string, value: string, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new UserError(`--${flag} must be a whole number from ${min} to ${max}.`);
  return number;
}

const print = (text = "") => process.stderr.write(`${text}\n`);

function summarize(result: CompileResult, elapsed: number): void {
  print();
  for (const { tool } of result.tools.slice(0, 12)) print(`  ${tile(tool.request.method)} ${tool.name.padEnd(40)} ${paint("dim", tool.title)}`);
  if (result.tools.length > 12) print(paint("dim", `  … and ${result.tools.length - 12} more`));
  for (const miss of result.routing?.misses ?? []) print(`  ${paint("yellow", "~")} "${miss.request}" went to ${miss.chose}, not ${miss.expected}`);
  const cost = result.costUsd ? `, $${result.costUsd.toFixed(2)} of Claude usage at API prices` : "";
  print(`\n${paint("bold", `Compiled in ${seconds(elapsed)}`)}${cost}\n  ${result.dir}`);
  if (result.tools.some(({ tool }) => needsCredentials(tool))) print(`  Credentials: copy .env.example to .env there and fill it in`);
}

/** One compile, shown in the terminal and passed on to whoever else is watching. */
async function run(options: CompileOptions, onEvent: (event: Stamped) => void): Promise<CompileResult> {
  const started = performance.now();
  const terminal = createReporter();
  const reporter = recorder(terminal, onEvent);
  let result: CompileResult;
  try {
    result = await compile(options, reporter);
  } catch (error) {
    reporter.emit({ type: "failed", message: (error as Error).message });
    throw error;
  } finally {
    terminal.stop();
  }
  await saveBuild(result.dir, reporter.events);
  summarize(result, performance.now() - started);
  return result;
}

/** Exit through `process.exit`, so the cursor comes back and any Claude we started stops too. */
const interrupted = () => process.exit(130);
const terminated = () => process.exit(143);

async function main(): Promise<void> {
  process.once("SIGINT", interrupted);
  process.once("SIGTERM", terminated);
  const { values, positionals } = parse();
  const [command = "", ...rest] = positionals;
  const openStart = !command && (values.inspect ?? process.stdout.isTTY);
  if (values.help || !(command || openStart)) {
    process.stdout.write(HELP);
    if (!values.help) process.exitCode = 1;
    return;
  }
  // Honours HTTPS_PROXY on the Node versions that have it; our Node 22 typings don't.
  (http as { setGlobalProxyFromEnv?: () => void }).setGlobalProxyFromEnv?.();
  const port = integer("port", values.port, 1, 65_535);
  const browse = (url: string) => {
    if (values.open && process.stdout.isTTY) openBrowser(url);
  };
  const keepRunning = async (inspector: Inspector) => {
    print(`\nInspector: ${paint("underline", inspector.url)}\n${paint("dim", "Ctrl+C to stop")}`);
    // From here, stop by closing the servers the inspector runs.
    process.off("SIGINT", interrupted);
    process.off("SIGTERM", terminated);
    process.once("SIGINT", inspector.close);
    process.once("SIGTERM", inspector.close);
    await inspector.closed;
    process.exit();
  };

  if (values["base-url"] !== undefined && !/^https?:\/\//.test(values["base-url"])) throw new UserError("--base-url must start with http:// or https://");
  const settings = {
    maxTools: integer("max-tools", values["max-tools"], 1, 500),
    include: regex("include", values.include),
    exclude: regex("exclude", values.exclude),
    readOnly: values["read-only"],
    baseUrl: values["base-url"],
    model: values.model,
    ai: values.ai,
    routingCheck: values["routing-check"],
    force: values.force,
  };
  /** Builds started from the page never replace anything, so there's nothing to confirm there. */
  const build: Build = async (request, publish) => {
    print();
    const options = { ...settings, source: request.source, goal: request.goal, readOnly: settings.readOnly || request.readOnly, keepBoth: true };
    return (await run(options, publish).catch((error: Error) => {
      print(`${paint("red", "✗")} ${error.message}`);
      throw error;
    })).dir;
  };

  if (openStart) {
    const inspector = await startInspector({ idle: true, port, model: values.model, build });
    browse(inspector.url);
    return keepRunning(inspector);
  }
  if (command === "inspect") {
    if (rest.length !== 1) throw new UserError("Usage: mcp-compile inspect <dir>");
    const inspector = await startInspector({ dir: rest[0]!, port, model: values.model, build });
    browse(inspector.url);
    return keepRunning(inspector);
  }
  if (command === "install") {
    if (rest.length !== 2) throw new UserError(`Usage: mcp-compile install <dir> <${CLIENTS.join("|")}>[,...]`);
    const { api } = await readProject(rest[0]!);
    for (const client of parseClients(rest[1]!)) print(`${paint("green", "✓")} ${await installClient(client, api.name.replace(/-mcp-server$/, ""), rest[0]!, values.force)}`);
    return;
  }
  if (command === "ask") {
    if (rest.length < 2) throw new UserError('Usage: mcp-compile ask <dir> "<question>"');
    const { tools } = await readProject(rest[0]!);
    await ask(rest[0]!, rest.slice(1).join(" "), tools, { model: values.model, allowWrites: values["allow-writes"] }, (event) => {
      if (event.type === "tool") print(`${paint("cyan", "→")} ${event.name} ${paint("dim", JSON.stringify(event.input))}`);
      else if (event.type === "result" && event.isError) print(`${paint("red", "✗")} ${event.text}${event.text?.startsWith("Blocked:") ? " Pass --allow-writes to permit it." : ""}`);
      else if (event.type === "answer") process.stdout.write(`${event.text}\n`);
    });
    return;
  }
  if (rest.length) throw new UserError(`Unexpected argument "${rest[0]}". Run mcp-compile --help for usage.`);

  const clients = values.install === undefined ? [] : parseClients(values.install); // fail on a typo before the work, not after
  // Don't leave a server running in CI unless asked to.
  const inspector = (values.inspect ?? process.stdout.isTTY) ? await startInspector({ port, model: values.model, build }) : undefined;
  if (inspector) print(`${paint("dim", "Watch it build:")} ${paint("underline", inspector.url)}\n`);
  let result: CompileResult;
  try {
    result = await run({ ...settings, source: command, goal: values.goal, out: values.out, name: values.name }, (event) => {
      inspector?.publish(event);
      // Only once there's something to watch: a mistyped URL shouldn't pop up a browser tab.
      if (event.type === "read" && inspector) browse(inspector.url);
    });
  } catch (error) {
    await inspector?.close();
    throw error;
  }
  for (const client of clients) print(`${paint("green", "✓")} ${await installClient(client, result.slug.replace(/_/g, "-"), result.dir, values.force)}`);
  if (inspector) {
    await inspector.attach(result.dir);
    await keepRunning(inspector);
  } else print(`\nTry it:  mcp-compile inspect ${result.dir}`);
}

main().catch((error: Error) => {
  // Expected failures get a sentence; anything else is a bug and keeps its stack.
  process.stderr.write(`${paint("red", "✗")} ${error instanceof UserError || error.name === "ClaudeError" ? error.message : error.stack}\n`);
  process.exitCode = 1;
});
