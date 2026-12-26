import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server } from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { ask } from "../ai/ask.ts";
import { loadBuild, type Stamped } from "../events.ts";
import { readProject } from "../generate.ts";
import { CLIENTS, type ClientName, installClient, isInstalled, launchCommand } from "../install.ts";
import { type Dict, UserError } from "../types.ts";

/** The page's own files. Nothing here is secret, so they load without the token; everything under /api needs it. */
const PAGE = new URL("./page/", import.meta.url);
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", woff2: "font/woff2" };
const FILES = new Set([
  ...["style.css", "app.js", "dom.js", "start.js", "build.js", "workbench.js", "ask.js", "json.js", "palette.js"],
  ...["world.js", "parts.js", "factory.js", "town.js", "lane.js", "vendor/three.module.min.js", "vendor/rounded-box.js"],
  ...["fonts/fredoka.woff2", "fonts/figtree.woff2"],
]);

/** What the page sends to start a build. */
export interface BuildRequest {
  source: string;
  goal: string;
  readOnly: boolean;
}
/** Compiles, reporting as it goes, and resolves to the finished server's folder. */
export type Build = (request: BuildRequest, publish: (event: Stamped) => void) => Promise<string>;

export interface Inspector {
  url: string;
  /** Show a build as it happens. */
  publish(event: Stamped): void;
  /** Serve a finished project: its tools become callable, and pages watching the build are told. */
  attach(dir: string): Promise<void>;
  close(): Promise<void>;
  /** Resolves when the inspector stops. */
  closed: Promise<void>;
}

const listen = (server: Server, port: number) =>
  new Promise<number>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve((server.address() as { port: number }).port);
    });
  });

/** Answers like the real API would, from the generated fixtures, so tools can be tried without credentials. */
function createMockApi(tools: Dict[], fixtures: Map<string, Dict>): Server {
  const routes = tools
    .map((tool) => ({
      method: tool.request.method,
      pattern: new RegExp(`^${tool.request.path.split("?")[0].split(/\{[^{}]*\}/).map((part: string) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`),
      variables: (tool.request.path.match(/\{/g) ?? []).length,
      response: fixtures.get(tool.name)?.cases?.[0]?.response,
    }))
    .sort((a, b) => a.variables - b.variables); // /users/me before /users/{id}
  return createServer((request, response) => {
    request.resume();
    let { pathname } = new URL(request.url ?? "/", "http://mock");
    try {
      pathname = decodeURIComponent(pathname);
    } catch {}
    const reply = routes.find((route) => route.method === request.method && route.pattern.test(pathname))?.response ?? { status: 200, contentType: "application/json", body: { ok: true } };
    response.writeHead(reply.status, reply.contentType ? { "content-type": reply.contentType } : {});
    response.end(reply.body === null || reply.status === 204 ? undefined : /json/.test(reply.contentType) ? JSON.stringify(reply.body) : String(reply.body));
  });
}

async function connect(dir: string, env: Record<string, string>): Promise<Client> {
  const client = new Client({ name: "mcp-compile-inspector", version: "1.0.0" });
  // Credentials come from the project's .env, or from the shell for a quick try.
  const inherited = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined));
  await client.connect(new StdioClientTransport({ ...launchCommand(dir), env: { ...getDefaultEnvironment(), ...inherited, ...env }, stderr: "ignore" }));
  return client;
}

async function readJson(request: IncomingMessage): Promise<Dict> {
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 5_000_000) throw new UserError("Request too large.");
  }
  return JSON.parse(text);
}

interface Project {
  dir: string;
  api: Dict;
  tools: Dict[];
  fixtures: Map<string, Dict>;
  build: Stamped[];
  mock: Server;
  mockEnv: Record<string, string>;
  clients: { live: Client; mock: Client };
  /** The generated server's own request builder, so the preview can't disagree with what gets sent. */
  buildRequest: (tool: Dict, args: Dict, api: Dict, env: Dict) => { url: URL; method: string; body: unknown; missingEnv: string[] };
}

async function open(dir: string): Promise<Project> {
  const { api, tools, fixtures } = await readProject(dir);
  if (!existsSync(path.join(dir, "node_modules"))) throw new UserError(`Run npm install in ${dir} first.`);
  const mock = createMockApi(tools, fixtures);
  const mockEnv = { [api.baseUrlEnv]: `http://127.0.0.1:${await listen(mock, 0)}` };
  const [live, mocked, build, { buildRequest }] = await Promise.all([
    connect(dir, {}),
    connect(dir, mockEnv),
    loadBuild(dir),
    import(pathToFileURL(path.resolve(dir, "src/request.js")).href),
  ]);
  return { dir, api, tools, fixtures, build, mock, mockEnv, clients: { live, mock: mocked }, buildRequest };
}

async function closeProject({ mock, clients }: Project): Promise<void> {
  mock.closeAllConnections();
  mock.close();
  await Promise.allSettled(Object.values(clients).map((client) => client.close()));
}

/** Servers compiled in the current folder, newest first. Only these can be opened from the page, because opening one runs its code. */
async function compiledHere(): Promise<{ dir: string; title: string; tools: number }[]> {
  const entries = await readdir(".", { withFileTypes: true });
  const found = await Promise.all(entries.filter((entry) => entry.isDirectory()).map(async ({ name }) => {
    try {
      const [api, tools, { mtimeMs }] = await Promise.all([readFile(path.join(name, "api.json"), "utf8"), readdir(path.join(name, "tools")), stat(path.join(name, "api.json"))]);
      const { title, baseUrlEnv } = JSON.parse(api);
      return baseUrlEnv && existsSync(path.join(name, "node_modules")) ? [{ dir: name, title: String(title), tools: tools.length, mtimeMs }] : [];
    } catch {
      return []; // some other folder
    }
  }));
  return found.flat().sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 6).map(({ dir, title, tools }) => ({ dir, title, tools }));
}

/** With `dir`, inspects a compiled server. Without, follows the build that's about to be published, or with `idle` waits for the page to start one. */
export async function startInspector({ dir, idle, port, model, build }: { dir?: string; idle?: boolean; port: number; model?: string; build?: Build }): Promise<Inspector> {
  let project = dir === undefined ? undefined : await open(dir);
  let building = !project && !idle;
  const history: Stamped[] = [];
  const watchers = new Set<(event: Dict) => void>();
  const tell = (event: Dict) => watchers.forEach((watcher) => watcher(event));
  const publish = (event: Stamped) => {
    building = event.type !== "failed";
    history.push(event);
    tell(event);
  };
  const attach = async (built: string) => {
    const opened = await open(built);
    if (project) await closeProject(project);
    project = opened;
    building = false;
    tell({ type: "ready" });
  };

  // The page can call the API with the user's credentials, so other sites and other local users must not reach
  // it: every request needs this token, and the Host check stops DNS rebinding.
  const token = randomBytes(16).toString("hex");
  const authorized = (given: string | null) => given !== null && given.length === token.length && timingSafeEqual(Buffer.from(given), Buffer.from(token));

  const server = createServer(async (request, response) => {
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify(body));
    };
    try {
      const url = new URL(request.url ?? "/", "http://localhost");
      const { port: actual } = server.address() as { port: number };
      if (![`127.0.0.1:${actual}`, `localhost:${actual}`].includes(request.headers.host ?? "")) return send(403, { error: "Unexpected Host header." });
      const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      if (request.method === "GET" && (file === "index.html" || FILES.has(file))) {
        if (file === "index.html" && !authorized(url.searchParams.get("token"))) return send(403, { error: "Open the full URL printed in the terminal, including the token." });
        const content = await readFile(new URL(file, PAGE));
        response.writeHead(200, {
          "content-type": TYPES[file.split(".").pop()!]!,
          "cache-control": "no-store",
          "referrer-policy": "no-referrer",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        });
        return response.end(content);
      }
      if (!authorized(request.headers["x-inspector-token"]?.toString() ?? null)) return send(403, { error: "Missing token." });

      const lines = () => {
        response.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
        return (event: Dict) => void response.write(`${JSON.stringify(event)}\n`);
      };

      if (request.method === "GET" && url.pathname === "/api/events") {
        const write = lines();
        history.forEach(write);
        write({ type: "caught-up" });
        if (!building) return void response.end();
        const watcher = (event: Dict) => {
          write(event);
          if (event.type !== "ready" && event.type !== "failed") return;
          watchers.delete(watcher);
          response.end();
        };
        watchers.add(watcher);
        return void response.on("close", () => watchers.delete(watcher));
      }
      if (building && url.pathname === "/api/server") return send(200, { building });
      if (building) return send(409, { error: "Still building.", building });
      if (request.method === "GET" && url.pathname === "/api/start") return send(200, { canBuild: Boolean(build), recent: await compiledHere() });
      if (build && request.method === "POST" && url.pathname === "/api/build") {
        const { source, goal, readOnly } = await readJson(request);
        if (typeof source !== "string" || !source.trim()) return send(400, { error: "Paste a link first." });
        building = true;
        history.length = 0;
        send(202, {});
        // The reason has already been published by the time this rejects.
        return void build({ source: source.trim(), goal: String(goal ?? ""), readOnly: readOnly === true }, publish).then(attach).catch((error: Error) => building && publish({ type: "failed", message: error.message, t: 0 }));
      }
      if (request.method === "POST" && url.pathname === "/api/open") {
        const wanted = (await readJson(request)).dir;
        if (!(await compiledHere()).some((item) => item.dir === wanted)) return send(404, { error: "There's no compiled server there." });
        await attach(wanted);
        return send(200, {});
      }
      if (!project) return send(url.pathname === "/api/server" ? 200 : 409, { idle: true, error: "No server is open." });
      const { dir, api, tools, fixtures, clients, mockEnv, buildRequest } = project;
      const clientName = api.name.replace(/-mcp-server$/, "");

      if (request.method === "GET" && url.pathname === "/api/server") {
        const listed = await clients.live.listTools();
        return send(200, {
          title: api.title,
          name: api.name,
          dir,
          canBuild: Boolean(build),
          baseUrl: process.env[api.baseUrlEnv] || api.baseUrl,
          instructions: clients.live.getInstructions(),
          build: project.build,
          config: { mcpServers: { [clientName]: launchCommand(dir) } },
          connected: Object.fromEntries(await Promise.all(CLIENTS.map(async (client) => [client, await isInstalled(client, clientName, dir)]))),
          tools: listed.tools.map((tool) => {
            const source = tools.find((item) => item.name === tool.name);
            return { ...tool, method: source?.request.method, path: source?.request.path, example: fixtures.get(tool.name)?.cases?.[0]?.args ?? {} };
          }),
        });
      }
      if (request.method === "POST" && url.pathname === "/api/preview") {
        const { name, arguments: args } = await readJson(request);
        const tool = tools.find((item) => item.name === name);
        if (!tool) return send(404, { error: "No such tool." });
        try {
          // No credentials in the environment we pass, so none can reach the page.
          const { url: target, method, body, missingEnv } = buildRequest(tool, args, api, { [api.baseUrlEnv]: process.env[api.baseUrlEnv] });
          return send(200, { method, url: target.href, body: typeof body === "string" ? body : body ? "(form or file upload)" : undefined, credentials: missingEnv });
        } catch (error) {
          return send(200, { problem: (error as Error).message });
        }
      }
      if (request.method === "POST" && url.pathname === "/api/connect") {
        const { client } = await readJson(request);
        if (!CLIENTS.includes(client)) return send(400, { error: "Unknown client." });
        try {
          return send(200, { message: await installClient(client as ClientName, clientName, dir, false) });
        } catch (error) {
          return send(200, { error: (error as Error).message });
        }
      }
      if (request.method === "POST" && url.pathname === "/api/call") {
        const { mode, name, arguments: args } = await readJson(request);
        const started = performance.now();
        const result = await clients[mode === "mock" ? "mock" : "live"].callTool({ name, arguments: args });
        return send(200, { result, ms: Math.round(performance.now() - started) });
      }
      if (request.method === "POST" && url.pathname === "/api/ask") {
        const { mode, question } = await readJson(request);
        const write = lines();
        const started = performance.now();
        try {
          await ask(dir, String(question), tools, { model, env: mode === "mock" ? mockEnv : {} }, (event) => write({ ...event, at: Math.round(performance.now() - started) }));
        } catch (error) {
          write({ type: "error", text: (error as Error).message });
        }
        return response.end();
      }
      send(404, { error: "Not found." });
    } catch (error) {
      if (response.headersSent) response.end();
      else send(500, { error: (error as Error).message });
    }
  });

  let actual: number | undefined;
  for (let candidate = port; actual === undefined; candidate++) {
    try {
      actual = await listen(server, candidate);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE" || candidate >= port + 20) throw error;
    }
  }
  let finish = () => {};
  const closed = new Promise<void>((resolve) => (finish = resolve));
  const close = async () => {
    server.closeAllConnections();
    server.close();
    if (project) await closeProject(project);
    finish();
  };
  return {
    url: `http://127.0.0.1:${actual}/?token=${token}`,
    publish,
    attach,
    close,
    closed,
  };
}
