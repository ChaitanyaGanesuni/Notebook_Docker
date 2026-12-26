import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { RoutingReport } from "./ai/enrich.ts";
import { slim } from "./schema.ts";
import { type Api, type CompiledTool, type Dict, type Tool, UserError } from "./types.ts";

const TEMPLATE = fileURLToPath(new URL("../templates/server/", import.meta.url));
/** Marks a directory as ours, so recompiling can replace it without --force. */
const MARKER = "api.json";

export interface Project {
  dir: string;
  slug: string;
  instructions: string;
  api: Api;
  tools: CompiledTool[];
  routing?: RoutingReport;
  /** False when descriptions came straight from the spec. */
  aiDescriptions: boolean;
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
export const serverName = (slug: string) => `${slug.replace(/_/g, "-")}-mcp-server`;
export const baseUrlEnv = (slug: string) => `${slug.toUpperCase()}_BASE_URL`;

/** Only empty directories, or ones we generated, may be written to. */
export async function checkTarget(dir: string, force: boolean): Promise<void> {
  const entries = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [] as string[];
    throw new UserError(`Can't write to ${dir}: ${error.message}`);
  });
  if (!entries.length) return;
  const ours = entries.includes(MARKER) && entries.includes("tools");
  if (!ours) throw new UserError(`${dir} already has other files in it. Choose another directory with --out.`);
  if (!force) throw new UserError(`${dir} already holds a compiled server. Pass --force to replace it (your .env is kept), or choose another --out.`);
}

export async function writeProject(project: Project): Promise<void> {
  const { dir, slug, api, tools } = project;
  await mkdir(dir, { recursive: true });
  // Replace only what we generate; .env, node_modules and anything the user added stay.
  for (const generated of ["tools", "src", "test/fixtures"]) await rm(path.join(dir, generated), { recursive: true, force: true });
  await cp(TEMPLATE, dir, { recursive: true });
  await mkdir(path.join(dir, "tools"), { recursive: true });
  await mkdir(path.join(dir, "test/fixtures"), { recursive: true });

  const name = serverName(slug);
  // npm requires semver; specs use dates, "v3", and worse.
  const version = /^\d+\.\d+\.\d+$/.test(api.version) ? api.version : "1.0.0";
  const usedAuth = new Set(tools.flatMap(({ tool }) => tool.request.security.flat()));
  const auth = Object.fromEntries(Object.entries(api.auth).filter(([id]) => usedAuth.has(id)));

  await writeFile(
    path.join(dir, "api.json"),
    json({ name, title: api.title, version, instructions: project.instructions, baseUrl: api.baseUrl, baseUrlEnv: baseUrlEnv(slug), userAgent: `${name}/${version}`, auth }),
  );
  await Promise.all(
    tools.flatMap(({ tool, cases }) => {
      const inputSchema = { ...tool.inputSchema, properties: Object.fromEntries(Object.entries<Dict>(tool.inputSchema.properties).map(([arg, schema]) => [arg, slim(schema)])) };
      return [
        writeFile(path.join(dir, "tools", `${tool.name}.json`), json({ ...tool, inputSchema })),
        writeFile(path.join(dir, "test/fixtures", `${tool.name}.json`), json({ tool: tool.name, cases })),
      ];
    }),
  );
  await writeFile(
    path.join(dir, "package.json"),
    json({
      name,
      version,
      description: `MCP server for the ${api.title}`,
      private: true,
      type: "module",
      bin: { [name]: "src/index.js" },
      scripts: { start: "node src/index.js", test: "node --test test/tools.test.js", inspect: "npx @modelcontextprotocol/inspector node src/index.js" },
      engines: { node: ">=20.12" },
      dependencies: { "@modelcontextprotocol/server": "^2.6.0" },
      devDependencies: { "@modelcontextprotocol/client": "^2.6.0" },
    }),
  );
  await writeFile(path.join(dir, ".gitignore"), "node_modules/\n.env\n.mcp-compile/\n");
  const envNames = [...new Set(Object.values(auth).flatMap((scheme) => scheme.env))];
  const optional = !tools.some(({ tool }) => needsCredentials(tool));
  await writeFile(
    path.join(dir, ".env.example"),
    [
      "# Copy to .env and fill in what you need. The server reads .env itself, so desktop apps pick it up too.",
      ...envNames.map((env) => (optional ? `# ${env}=  (optional)` : `${env}=`)),
      `# ${baseUrlEnv(slug)}=${api.baseUrl}`,
      "",
    ].join("\n"),
  );
  await writeFile(path.join(dir, "README.md"), readme(project, name, envNames, optional));
}

function readme({ dir, api, tools, routing, slug, aiDescriptions }: Project, name: string, envNames: string[], optional: boolean): string {
  const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");
  const config = { mcpServers: { [slug]: { command: "node", args: [path.join(path.resolve(dir), "src/index.js")] } } };
  return `# ${name}

MCP server for the ${api.title}, compiled by mcp-compile from \`${api.source}\`.

## Set up

\`\`\`bash
npm install
npm test          # every tool, against a mock of the API
npm run inspect   # official MCP Inspector
\`\`\`
${envNames.length ? `\n${optional ? "Optional credentials" : "Credentials"} go in \`.env\` (see \`.env.example\`): ${envNames.map((env) => `\`${env}\``).join(", ")}.\n` : ""}${api.baseUrl ? "" : `\nThe spec doesn't say where the API lives. Set \`${baseUrlEnv(slug)}\` in \`.env\`.\n`}
To use it in Claude Desktop or Cursor, add this to the client's MCP config, or run \`mcp-compile install\`:

\`\`\`json
${JSON.stringify(config, null, 2)}
\`\`\`

## Tools

| Tool | Calls | |
| --- | --- | --- |
${tools.map(({ tool }) => `| \`${tool.name}\` | \`${cell(`${tool.request.method} ${tool.request.path}`)}\` | ${cell(tool.title)} |`).join("\n")}

Each tool is one file in \`tools/\`. Edit a description there, or delete a file to remove its tool.
${aiDescriptions ? "\nDescriptions were written by Claude from the API's docs. If you don't trust the source of those docs, read them before use.\n" : ""}${routing ? `\n## Routing check\n\nA fresh model saw only the tool descriptions and picked the intended tool for ${routing.correct} of ${routing.total} realistic requests.\n${routing.misses.length ? `\n${routing.misses.map((miss) => `- "${cell(miss.request)}" went to \`${miss.chose}\`, not \`${miss.expected}\``).join("\n")}\n` : ""}` : ""}`;
}

/** False when the API also accepts calls without credentials. */
export const needsCredentials = (tool: Tool): boolean => tool.request.security.length > 0 && tool.request.security.every((ids) => ids.length > 0);

/** Rough tokens the tool list costs in every conversation that has this server connected. */
export function contextCost(tools: CompiledTool[]): number {
  const text = tools.map(({ tool }) => JSON.stringify({ name: tool.name, description: tool.description, inputSchema: slim(tool.inputSchema) })).join("");
  return Math.round(text.length / 4);
}

export async function readProject(dir: string): Promise<{ api: Dict; tools: Dict[]; fixtures: Map<string, Dict> }> {
  const read = async (file: string) => JSON.parse(await readFile(path.join(dir, file), "utf8"));
  const list = async (folder: string) => (await readdir(path.join(dir, folder)).catch(() => [])).filter((file) => file.endsWith(".json")).sort();
  try {
    const api = await read("api.json");
    const tools = await Promise.all((await list("tools")).map((file) => read(`tools/${file}`)));
    const fixtures = await Promise.all((await list("test/fixtures")).map((file) => read(`test/fixtures/${file}`)));
    return { api, tools, fixtures: new Map(fixtures.map((fixture) => [fixture.tool, fixture])) };
  } catch (error) {
    throw new UserError(`${dir} isn't a compiled server: ${(error as Error).message}`);
  }
}
