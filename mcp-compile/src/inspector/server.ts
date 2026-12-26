import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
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
const FILES = new Set(["style.css", "app.js", "dom.js", "stage.js", "mosaic.js", "workbench.js", "json.js", "ask.js", "palette.js", "fonts/archivo.woff2", "fonts/martian-mono.woff2"]);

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

/** With `dir`, inspects a compiled server. Without, waits for `attach` and shows the build until then. */
export async function startInspector({ dir, port, model }: { dir?: string; port: number; model?: string }): Promise<Inspector> {
  let project = dir === undefined ? undefined : await open(dir);
  const history: Stamped[] = [];
  const watchers = new Set<(event: Dict) => void>();
  const tell = (event: Dict) => watchers.forEach((watcher) => watcher(event));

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
        if (project) return void response.end();
        const watcher = (event: Dict) => {
          write(event);
          if (event.type !== "ready" && event.type !== "failed") return;
          watchers.delete(watcher);
          response.end();
        };
        watchers.add(watcher);
        return void response.on("close", () => watchers.delete(watcher));
      }
      if (!project && url.pathname === "/api/server") return send(200, { building: true });
      if (!project) return send(409, { error: "Still building.", building: true });
      const { dir, api, tools, fixtures, clients, mockEnv, build, buildRequest } = project;
      const clientName = api.name.replace(/-mcp-server$/, "");

      if (request.method === "GET" && url.pathname === "/api/server") {
        const listed = await clients.live.listTools();
        return send(200, {
          title: api.title,
          name: api.name,
          baseUrl: process.env[api.baseUrlEnv] || api.baseUrl,
          instructions: clients.live.getInstructions(),
          build,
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
    process.off("SIGINT", close);
    process.off("SIGTERM", close);
    server.closeAllConnections();
    server.close();
    project?.mock.closeAllConnections();
    project?.mock.close();
    await Promise.allSettled(Object.values(project?.clients ?? {}).map((client) => client.close()));
    finish();
  };
  // Until there's a project, Ctrl+C should simply stop the build.
  const handleSignals = () => {
    process.once("SIGINT", close);
    process.once("SIGTERM", close);
  };
  if (project) handleSignals();
  return {
    url: `http://127.0.0.1:${actual}/?token=${token}`,
    publish(event) {
      history.push(event);
      tell(event);
    },
    async attach(built) {
      project = await open(built);
      handleSignals();
      tell({ type: "ready" });
    },
    close,
    closed,
  };
}
