import { readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { buildRequest } from "./request.js";
import { toError, toResult } from "./response.js";

const root = new URL("../", import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));

export const api = readJson("api.json");
/** One file per tool. Edit a description, or delete a file to remove its tool. */
export const tools = readdirSync(new URL("tools/", root))
  .filter((file) => file.endsWith(".json"))
  .sort()
  .map((file) => readJson(`tools/${file}`));

const TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS) || 30_000;
const MAX_RETRY_WAIT_MS = 10_000;

/** How long to wait before retrying, or undefined to give up. */
function retryDelay(response, method, attempt) {
  if (attempt >= 2) return undefined;
  // A 429 was never processed. A 5xx may have been, so only repeat calls that are safe to repeat.
  const retryable = response.status === 429 || ([502, 503, 504].includes(response.status) && !["POST", "PATCH"].includes(method));
  if (!retryable) return undefined;
  const header = response.headers.get("retry-after");
  const seconds = header === null ? NaN : Number.isNaN(Number(header)) ? (Date.parse(header) - Date.now()) / 1000 : Number(header);
  const wait = Number.isNaN(seconds) ? 500 * 2 ** attempt : Math.max(0, seconds * 1000);
  return wait <= MAX_RETRY_WAIT_MS ? wait : undefined;
}

/** Follows redirects by hand: fetch only strips Authorization across origins, not X-API-Key and friends. */
async function follow(request, signal) {
  let { url } = request;
  const headers = new Headers(request.headers);
  for (let hop = 0; hop < 6; hop++) {
    const response = await fetch(url, { method: request.method, headers, body: request.body, redirect: "manual", signal });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status > 399 || !location) return response;
    await response.body?.cancel();
    const next = new URL(location, url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      throw new Error(`The API redirected this ${request.method} to ${next.origin}${next.pathname}. It was not repeated there; check the base URL.`);
    }
    if (next.origin !== url.origin) request.authHeaders.forEach((name) => headers.delete(name));
    url = next;
  }
  throw new Error("The API redirected too many times.");
}

/** Older Node versions ignore HTTPS_PROXY unless told otherwise, and then fail with a misleading DNS error. */
function proxyHint() {
  const ignored = (process.env.HTTPS_PROXY || process.env.https_proxy) && !http.setGlobalProxyFromEnv && !process.env.NODE_USE_ENV_PROXY;
  return ignored ? " This Node ignores HTTPS_PROXY: start the server with NODE_USE_ENV_PROXY=1 (needs Node 22.21 or newer)." : "";
}

export async function callTool(tool, args, { env = process.env, signal } = {}) {
  const request = buildRequest(tool, args, api, env);
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    for (let attempt = 0; ; attempt++) {
      const response = await follow(request, combined);
      const delay = retryDelay(response, request.method, attempt);
      if (delay === undefined) return response.ok ? await toResult(response, tool, request.url) : await toError(response, tool, request);
      await response.body?.cancel();
      await sleep(delay, undefined, { signal: combined });
    }
  } catch (error) {
    if (timeout.aborted) throw new Error(`The API didn't answer within ${TIMEOUT_MS / 1000} seconds. Try a narrower request.`);
    // Name the host only: the full URL can carry an API key.
    if (error.message === "fetch failed") throw new Error(`Could not reach ${request.url.host}: ${error.cause?.message || error.cause?.code || "network error"}.${proxyHint()}`);
    throw error;
  }
}

export function createServer({ env = process.env } = {}) {
  const server = new McpServer({ name: api.name, title: api.title, version: api.version }, { instructions: api.instructions });
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      { title: tool.title, description: tool.description, inputSchema: fromJsonSchema(tool.inputSchema), annotations: tool.annotations },
      // Anything thrown becomes an `isError` result whose text the model reads.
      (args, ctx) => callTool(tool, args, { env, signal: ctx.mcpReq.signal }),
    );
  }
  return server;
}
