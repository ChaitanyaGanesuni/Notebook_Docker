import { existsSync } from "node:fs";
import path from "node:path";
import { ClaudeError, type ClaudeOptions, usage } from "./ai/claude.ts";
import { checkRouting, describeTools, planWithAi, planWithoutAi, type Plan, type RoutingReport, writeRequests } from "./ai/enrich.ts";
import type { BuildEvent, EndpointRow } from "./events.ts";
import { checkTarget, contextCost, serverName, writeProject } from "./generate.ts";
import { loadApi } from "./load/index.ts";
import { type Filters, filterOperations } from "./select.ts";
import { slugify, snake } from "./text.ts";
import { buildCases, buildTool } from "./tools.ts";
import { type CompiledTool, UserError } from "./types.ts";
import { describeFailures, installDependencies, runTests } from "./verify.ts";

export interface CompileOptions extends Filters {
  source: string;
  out?: string;
  name?: string;
  goal: string;
  maxTools: number;
  baseUrl?: string;
  model?: string;
  ai: boolean;
  routingCheck: boolean;
  force: boolean;
  /** When the folder is taken, write to the next free name instead of stopping. */
  keepBoth?: boolean;
}

/** Progress reporting, so the pipeline knows nothing about terminals. */
export interface Reporter {
  start(label: string): void;
  update(detail: string): void;
  done(detail: string): void;
  warn(message: string): void;
  /** Structured detail for anything richer than a line of text. */
  emit(event: BuildEvent): void;
}

export interface CompileResult {
  dir: string;
  slug: string;
  tools: CompiledTool[];
  tests: { passed: number };
  routing?: RoutingReport;
  costUsd: number;
}

export async function compile(options: CompileOptions, report: Reporter): Promise<CompileResult> {
  usage.calls = usage.costUsd = 0; // the inspector can compile more than once
  let claude: ClaudeOptions | undefined = options.ai ? { model: options.model } : undefined;
  const wantedSlug = options.name ? snake(options.name).slice(0, 24) : undefined;
  if (options.name && !wantedSlug) throw new UserError("--name needs at least one letter or digit.");
  /** Without Claude the build still works, so say what was lost and carry on. */
  const withoutClaude = (error: unknown) => {
    if (!(error instanceof ClaudeError)) throw error;
    claude = undefined;
    report.warn(`${error.message}. Continuing with the spec's own names and descriptions.`);
  };
  if (options.out) await checkTarget(options.out, options.force);

  const steps = ["Read the API", "Choose tools", ...(options.ai ? ["Write descriptions", ...(options.routingCheck ? ["Check routing"] : [])] : []), "Generate and test"];
  report.emit({ type: "start", source: options.source, steps, ai: options.ai });
  report.start("Read the API");
  const { api, kind } = await loadApi(options.source, { slug: wantedSlug, claude, warn: report.warn, progress: report.update });
  if (options.baseUrl) api.baseUrl = options.baseUrl.replace(/\/+$/, "");
  const operations = filterOperations(api.operations, options);
  if (!operations.length) throw new UserError(`None of the ${api.operations.length} operations match your filters.`);
  report.done(`${kind}, ${api.title}, ${api.operations.length} endpoints${operations.length < api.operations.length ? ` (${operations.length} after filters)` : ""}`);

  const kept = new Set(operations);
  // Same-tag endpoints side by side, so the picture of the API shows its parts.
  const order = new Map<string, number>();
  for (const op of api.operations) if (!order.has(op.tag)) order.set(op.tag, order.size);
  const pictured = [...api.operations].sort((a, b) => order.get(a.tag)! - order.get(b.tag)!);
  const endpoints = pictured.map((op): EndpointRow => [op.method, op.path, op.tag, kept.has(op) ? 1 : 0]);
  report.emit({ type: "read", title: api.title, kind, baseUrl: api.baseUrl, endpoints });

  const position = new Map(pictured.map((op, index) => [op, index]));

  report.start("Choose tools");
  const planOptions = { goal: options.goal, maxTools: options.maxTools, slug: wantedSlug };
  let plan: Plan | undefined;
  if (claude) plan = await planWithAi(api, operations, planOptions, claude, (op) => report.emit({ type: "picked", endpoint: position.get(op)! })).catch(withoutClaude) as Plan | undefined;
  plan ??= planWithoutAi(api, operations, planOptions);
  const { slug } = plan;
  report.done(plan.chosen.length < operations.length ? `${plan.chosen.length} of ${operations.length}, named ${slug}_*` : `all ${plan.chosen.length}, named ${slug}_*`);

  let dir = path.resolve(options.out ?? serverName(slug));
  for (let copy = 2; options.keepBoth && existsSync(dir); copy++) dir = path.resolve(`${serverName(slug)}-${copy}`);
  if (!options.out) await checkTarget(dir, options.force);

  renameAuthEnv(api.auth, api.title, slug, wantedSlug);
  if (!Object.keys(api.auth).length) {
    // Plenty of specs (GitHub's included) forget to declare auth, so leave a way to supply a token.
    api.auth.token = { kind: "bearer", env: [`${slug.toUpperCase()}_TOKEN`], inferred: true };
  }
  const built = plan.chosen.map(({ op, name }) => ({ op, ...buildTool(api, op, name) }));

  report.emit({ type: "chosen", slug, tools: built.map(({ op, tool }) => ({ name: tool.name, title: tool.title, endpoint: position.get(op)!, spec: tool.description })) });

  let routing: RoutingReport | undefined;
  let examples = new Map<string, Record<string, unknown>>();
  let described = 0;
  if (claude) {
    const settings = claude;
    report.start("Write descriptions");
    // The routing requests come from the docs, not from our descriptions, so the two can run side by side.
    const requests = options.routingCheck ? writeRequests(built, settings).catch((error: Error) => error) : undefined;
    void requests?.then((written) => {
      if (!(written instanceof Error)) report.emit({ type: "requests", requests: written });
    });
    const { descriptions, failures } = await describeTools(api, built, settings, (done, written) => {
      report.emit({ type: "described", tools: written });
      report.update(`${done}/${built.length}`);
    }, (tool, text, fresh) => report.emit({ type: "writing", tool, text, ...(fresh && { fresh }) }));
    for (const { tool } of built) {
      const written = descriptions.get(tool.name);
      if (!written) continue;
      described++;
      tool.title = written.title || tool.title;
      tool.description = written.description;
      for (const [arg, description] of Object.entries(written.argumentDescriptions)) tool.inputSchema.properties[arg].description = description;
      if (written.example) examples.set(tool.name, written.example);
    }
    if (failures.length) report.warn(`${built.length - described} tools kept the spec's description: ${failures[0]}`);
    report.done(`${described} of ${built.length} by Claude Code`);

    if (requests && described) {
      report.start("Check routing");
      const written = await requests;
      const checked = written instanceof Error ? written : await checkRouting(built.map(({ tool }) => tool), written, settings, (decision) => report.emit({ type: "decided", ...decision })).catch((error: Error) => error);
      if (checked instanceof Error) {
        report.done("skipped");
        report.warn(`Routing check failed: ${checked.message}`);
      } else {
        routing = checked;
        report.emit({ type: "routed", misses: routing.misses });
        report.done(`Claude picked the right tool for ${routing.correct} of ${routing.total} realistic requests`);
      }
    }
  }

  const tools: CompiledTool[] = built.map(({ op, tool }) => ({ op, tool, cases: buildCases(api, op, tool, examples.get(tool.name)) }));
  const loosened = built.filter((item) => item.loosened).length;
  if (loosened) report.warn(`${loosened} tools take deeply nested input; the deepest parts accept any object.`);
  const untested = tools.filter((item) => !item.cases.length).map((item) => item.tool.name);
  if (untested.length) report.warn(`No request test for ${untested.join(", ")}: couldn't make up arguments that satisfy the schema.`);
  if (!api.baseUrl) report.warn("The spec has no server address. Pass --base-url, or set it in .env.");

  report.start("Generate and test");
  await writeProject({ dir, slug, instructions: plan.instructions, api, tools, routing, aiDescriptions: described > 0 });
  report.update("npm install");
  await installDependencies(dir);
  report.update("running tests");
  const perTool = tools.map(({ tool, cases }) => [tool.name, cases.length + (tool.inputSchema.required?.length ? 1 : 0)]);
  report.emit({ type: "testing", perTool: Object.fromEntries(perTool) });
  const tests = await runTests(dir, (name, ok) => report.emit({ type: "tested", name, ok }));
  if (tests.failed) {
    throw new UserError(`${tests.failed} generated tests failed (${tests.passed} passed). The server is in ${dir}, but don't trust the tools below:\n${describeFailures(tests.output)}`);
  }
  report.done(`${tests.passed} tests passed, ~${(contextCost(tools) / 1000).toFixed(1)}k tokens of tool definitions`);
  report.emit({ type: "done", tests: tests.passed, costUsd: usage.costUsd });
  return { dir, slug, tools, tests, routing, costUsd: usage.costUsd };
}

/** The spec is loaded before the service gets its final name, so bring the variable names in line with it. */
function renameAuthEnv(auth: Record<string, { env: string[] }>, title: string, slug: string, wanted: string | undefined): void {
  const from = `${(wanted ?? slugify(title)).toUpperCase()}_`;
  const to = `${slug.toUpperCase()}_`;
  for (const scheme of Object.values(auth)) scheme.env = scheme.env.map((name) => (name.startsWith(from) ? to + name.slice(from.length) : name));
}
