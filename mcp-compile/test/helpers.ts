import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after } from "node:test";
import { compile, type CompileOptions, type Reporter } from "../src/compile.ts";
import { planWithoutAi } from "../src/ai/enrich.ts";
import { writeProject } from "../src/generate.ts";
import { loadApi } from "../src/load/index.ts";
import { filterOperations } from "../src/select.ts";
import { buildCases, buildTool } from "../src/tools.ts";

export const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

/** Runs when the file's tests are all done. `after` inside a hook would fire as soon as that hook ends. */
const cleanups: (() => void)[] = [];
export const cleanup = (task: () => void) => void cleanups.push(task);
after(() => cleanups.forEach((task) => task()));

/** Inside this package, so generated servers resolve the SDK from our node_modules without an npm install. */
export function tempDir(): string {
  const dir = mkdtempSync(fileURLToPath(new URL("./.tmp-", import.meta.url)));
  cleanup(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export const quiet: Reporter & { warnings: string[] } = { warnings: [], start() {}, update() {}, done() {}, emit() {}, warn(message) { this.warnings.push(message); } };

export async function load(name: string) {
  const warnings: string[] = [];
  const { api, kind } = await loadApi(fixture(name), { claude: undefined, warn: (message) => warnings.push(message), progress() {} });
  return { api, kind, warnings };
}

/** Compile without npm or Claude. */
export async function build(name: string, change?: (api: Awaited<ReturnType<typeof load>>["api"]) => void) {
  const { api, warnings } = await load(name);
  change?.(api);
  const plan = planWithoutAi(api, filterOperations(api.operations, {}), { goal: "", maxTools: 100 });
  const tools = plan.chosen.map(({ op, name: toolName }) => {
    const { tool } = buildTool(api, op, toolName);
    return { op, tool, cases: buildCases(api, op, tool) };
  });
  const dir = path.join(tempDir(), "server");
  await writeProject({ dir, slug: plan.slug, instructions: plan.instructions, api, tools, aiDescriptions: false });
  return { dir, api, tools, warnings, slug: plan.slug, tool: (suffix: string) => tools.find(({ tool }) => tool.name.endsWith(suffix))!.tool };
}

export const options = (overrides: Partial<CompileOptions>): CompileOptions => ({ source: "", goal: "", maxTools: 30, ai: false, routingCheck: true, force: false, ...overrides });
export { compile };
