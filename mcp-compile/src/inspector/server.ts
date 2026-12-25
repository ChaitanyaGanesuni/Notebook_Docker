import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { ask } from "../ai/ask.ts";
import { readProject } from "../generate.ts";
import { launchCommand } from "../install.ts";
import { type Dict, UserError } from "../types.ts";

const PAGE = fileURLToPath(new URL("./index.html", import.meta.url));

export interface Inspector {
  url: string;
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

export async function startInspector({ dir, port, model }: { dir: string; port: number; model?: string }): Promise<Inspector> {
  const { api, tools, fixtures } = await readProject(dir);
  if (!existsSync(path.join(dir, "node_modules"))) throw new UserError(`Run npm install in ${dir} first.`);

  const mock = createMockApi(tools, fixtures);
  const mockEnv = { [api.baseUrlEnv]: `http://127.0.0.1:${await listen(mock, 0)}` };
  const clients: Record<string, Client> = { live: await connect(dir, {}), mock: await connect(dir, mockEnv) };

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
      if (request.method === "GET" && url.pathname === "/") {
        if (!authorized(url.searchParams.get("token"))) return send(403, { error: "Open the full URL printed in the terminal, including the token." });
        response.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "referrer-policy": "no-referrer",
          "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:",
        });
        return response.end(await readFile(PAGE));
      }
      if (!authorized(request.headers["x-inspector-token"]?.toString() ?? null)) return send(403, { error: "Missing token." });

      if (request.method === "GET" && url.pathname === "/api/server") {
        const listed = await clients.live!.listTools();
        return send(200, {
          title: api.title,
          name: api.name,
          baseUrl: process.env[api.baseUrlEnv] || api.baseUrl,
          instructions: clients.live!.getInstructions(),
          tools: listed.tools.map((tool) => {
            const source = tools.find((item) => item.name === tool.name);
            return { ...tool, method: source?.request.method, path: source?.request.path, example: fixtures.get(tool.name)?.cases?.[0]?.args ?? {} };
          }),
        });
      }
      if (request.method === "POST" && url.pathname === "/api/call") {
        const { mode, name, arguments: args } = await readJson(request);
        const started = performance.now();
        const result = await clients[mode === "mock" ? "mock" : "live"]!.callTool({ name, arguments: args });
        return send(200, { result, ms: Math.round(performance.now() - started) });
      }
      if (request.method === "POST" && url.pathname === "/api/ask") {
        const { mode, question } = await readJson(request);
        response.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
        const write = (event: Dict) => response.write(`${JSON.stringify(event)}\n`);
        try {
          await ask(dir, String(question), tools, { model, env: mode === "mock" ? mockEnv : {} }, (event) => write({ ...event }));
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
    mock.closeAllConnections();
    mock.close();
    await Promise.allSettled(Object.values(clients).map((client) => client.close()));
    finish();
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  return { url: `http://127.0.0.1:${actual}/?token=${token}`, close, closed };
}
