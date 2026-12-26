import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fullNames } from "../src/ai/enrich.ts";
import { checkTarget } from "../src/generate.ts";
import { addToConfig, configPath, launchCommand, parseClients } from "../src/install.ts";
import { startInspector } from "../src/inspector/server.ts";
import { filterOperations, rankOperations } from "../src/select.ts";
import { uniqueName } from "../src/tools.ts";
import { build, compile, fixture, load, options, quiet, tempDir } from "./helpers.ts";

/** Stand-in for the `claude` binary: a script that prints whatever `respond` returns for the prompt. */
function fakeClaude(respond: string): void {
  const file = path.join(tempDir(), "claude");
  writeFileSync(file, `#!/usr/bin/env node\nlet prompt = "";\nprocess.stdin.on("data", (c) => prompt += c).on("end", () => {\n${respond}\n});\n`);
  chmodSync(file, 0o755);
  process.env.CLAUDE_BIN = file;
}

test("selection: filters, goal, and spread", async () => {
  const { api } = await load("kitchen-sink.yaml");
  assert.ok(!filterOperations(api.operations, {}).some((op) => op.deprecated));
  assert.deepEqual(filterOperations(api.operations, { readOnly: true }).map((op) => op.key), ["GET /files/{path}"]);
  assert.deepEqual(filterOperations(api.operations, { include: /nodes/, exclude: /DELETE/ }).map((op) => op.key), ["PUT /nodes/{id}"]);
  assert.deepEqual(rankOperations(filterOperations(api.operations, {}), "upload things", 1).map((op) => op.key), ["POST /upload"]);
});

test("tool names are unique, prefixed once and short", () => {
  const taken = new Set<string>();
  assert.equal(uniqueName("acme", "acme_get_user", taken), "acme_get_user");
  assert.equal(uniqueName("acme", "getUser", taken), "acme_get_user_2");
  assert.ok(uniqueName("acme", "x".repeat(90), taken).length <= 48);
  assert.equal(fullNames("Use create_refund, not acme_get_user or a_b.", "acme", ["acme_create_refund", "acme_get_user"]), "Use acme_create_refund, not acme_get_user or a_b.");
});

test("Claude's answers are used only where they check out", async () => {
  fakeClaude(`
    const schema = JSON.parse(process.argv[process.argv.indexOf("--json-schema") + 1]).properties;
    const reply = (value) => console.log(JSON.stringify({ type: "result", is_error: false, structured_output: value, total_cost_usd: 0.01 }));
    if (schema.service) return reply({ service: "Sink!", instructions: "Start with read_file.", tools: [{ operation: 0, name: "read_file" }, { operation: 0, name: "again" }, { operation: 99, name: "invented" }] });
    if (schema.requests) return reply({ requests: [{ operation: 0, message: "open the readme" }] });
    if (schema.choices) return reply({ choices: [{ message: 0, tool: "sink_read_file" }] });
    const names = [...prompt.matchAll(/^### (\\S+)/gm)].map((match) => match[1]);
    reply({ tools: names.map((tool) => ({ tool, title: "T", summary: "Reads a file", useWhen: "use when the user wants a file", insteadUse: [{ tool: "sink_made_up", when: "never" }], arguments: [{ name: "nope", description: "x" }, { name: "ids", description: "Better" }], exampleArguments: { path: "a.md", bogus: 1 } })) });
  `);
  const dir = path.join(tempDir(), "out");
  mkdirSync(dir);
  const result = await compile(options({ source: fixture("kitchen-sink.yaml"), out: dir, ai: true }), quiet);
  assert.equal(result.slug, "sink");
  assert.equal(result.tools.length, 5, "operations the model forgot are still included");
  const { tool, cases } = result.tools[0]!;
  assert.equal(tool.name, "sink_read_file");
  assert.equal(tool.description, "Reads a file.\nUse when the user wants a file.", "made-up sibling is dropped");
  assert.equal(tool.inputSchema.properties.ids.description, "Better");
  assert.ok(!cases.some((item) => item.name === "example"), "invalid example is dropped");
  assert.deepEqual(result.routing, { total: 1, correct: 1, misses: [] });
  const api = JSON.parse(readFileSync(path.join(dir, "api.json"), "utf8"));
  assert.equal(api.instructions, "Start with sink_read_file.");
  assert.deepEqual(api.auth.key.env, ["SINK_API_KEY"], "env names follow the final service name");
});

test("without a working Claude the build falls back and says so", async () => {
  fakeClaude(`console.log(JSON.stringify({ is_error: true, result: "Not logged in · Please run /login" })); process.exitCode = 1;`);
  quiet.warnings.length = 0;
  const result = await compile(options({ source: fixture("kitchen-sink.yaml"), out: path.join(tempDir(), "out"), ai: true }), quiet);
  assert.equal(result.tools.length, 5);
  assert.match(quiet.warnings[0]!, /Not logged in.*Continuing/);
});

test("never writes over somebody's files", async () => {
  const dir = tempDir();
  writeFileSync(path.join(dir, "thesis.txt"), "mine");
  await assert.rejects(checkTarget(dir, true), /already has other files/);
  const { dir: compiled } = await build("kitchen-sink.yaml");
  await assert.rejects(checkTarget(compiled, false), /--force/);
  await checkTarget(compiled, true);
});

test("client config: merges, backs up, and refuses to guess", async () => {
  assert.equal(configPath("claude-desktop", "darwin", "/Users/ada"), "/Users/ada/Library/Application Support/Claude/claude_desktop_config.json");
  assert.deepEqual(parseClients("cursor, claude-code"), ["cursor", "claude-code"]);
  assert.throws(() => parseClients("vim"), /Unknown client/);

  const file = path.join(tempDir(), "nested/mcp.json");
  await addToConfig(file, "sink", "/srv/sink", false);
  writeFileSync(file, JSON.stringify({ theme: "dark", mcpServers: { other: { command: "x" }, sink: { ...launchCommand("/srv/sink"), env: { KEEP: "1" } } } }));
  await addToConfig(file, "sink", "/srv/sink", false);
  const config = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(config.theme, "dark");
  assert.deepEqual(config.mcpServers.other, { command: "x" });
  assert.deepEqual(config.mcpServers.sink, { ...launchCommand("/srv/sink"), env: { KEEP: "1" } });
  assert.ok(existsSync(`${file}.bak`));
  await assert.rejects(addToConfig(file, "sink", "/srv/elsewhere", false), /different server/);
  writeFileSync(file, "{ // comment\n}");
  await assert.rejects(addToConfig(file, "sink", "/srv/sink", true), /left alone/);
  assert.equal(readFileSync(file, "utf8"), "{ // comment\n}");
});

test("inspector: serves tools and mock calls, and only to its own page", async () => {
  const { dir, tool } = await build("kitchen-sink.yaml");
  mkdirSync(path.join(dir, "node_modules"));
  const inspector = await startInspector({ dir, port: 6400 });
  try {
    const url = new URL(inspector.url);
    const token = url.searchParams.get("token")!;
    assert.equal((await fetch(`${url.origin}/`)).status, 403);
    assert.equal((await fetch(`${url.origin}/api/server`)).status, 403);
    assert.match(await (await fetch(inspector.url)).text(), /<title>MCP inspector/);
    const headers = { "x-inspector-token": token };
    const server = await (await fetch(`${url.origin}/api/server`, { headers })).json() as any;
    assert.equal(server.tools.length, 5);
    const body = JSON.stringify({ mode: "mock", name: tool("update_nodes").name, arguments: { id: 1, body_id: "a", name: "b" } });
    const { result } = await (await fetch(`${url.origin}/api/call`, { method: "POST", headers, body })).json() as any;
    assert.ok(!result.isError, JSON.stringify(result));
    assert.ok(JSON.parse(result.content[0].text).createdAt);
  } finally {
    await inspector.close();
  }
});
