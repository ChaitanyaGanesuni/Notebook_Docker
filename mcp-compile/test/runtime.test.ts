import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { runTests } from "../src/verify.ts";
import { build, cleanup } from "./helpers.ts";

type Handler = (request: IncomingMessage, response: ServerResponse) => void;
const open = async (handler: Handler) => {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanup(() => server.close());
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
};

let runtime: any;
let fit: any;
let built: Awaited<ReturnType<typeof build>>;
let handler: Handler;
let requests: IncomingMessage[] = [];
let env: Record<string, string>;
const call = (suffix: string, args: object, extra = {}) => runtime.callTool(built.tool(suffix), args, { env: { ...env, ...extra } });
const text = (result: any) => result.content[0].text as string;

before(async () => {
  built = await build("kitchen-sink.yaml");
  runtime = await import(pathToFileURL(path.join(built.dir, "src/server.js")).href);
  ({ fit } = await import(pathToFileURL(path.join(built.dir, "src/response.js")).href));
  const url = await open((request, response) => {
    requests.push(request);
    handler(request, response);
  });
  env = { KITCHEN_SINK_BASE_URL: url, KITCHEN_SINK_API_KEY: "s3cret" };
});

test("the generated tests pass, and fail when a tool is wired wrong", async () => {
  const good = await runTests(built.dir);
  assert.equal(good.failed, 0, good.output);
  assert.ok(good.passed >= 10);
  // Same tools, one binding broken: a test suite that still passes would be worthless.
  const broken = await build("kitchen-sink.yaml");
  const { readFileSync, writeFileSync } = await import("node:fs");
  const file = path.join(broken.dir, "tools", `${broken.tool("files_get_content").name}.json`);
  const tool = JSON.parse(readFileSync(file, "utf8"));
  tool.request.params[1].name = "filter";
  writeFileSync(file, JSON.stringify(tool));
  assert.ok((await runTests(broken.dir)).failed > 0);
});

test("path arguments can't escape their endpoint", async () => {
  requests = [];
  for (const value of ["..", "a/../../admin", ".", ""]) await assert.rejects(call("files_get_content", { path: value }), /path segments/);
  assert.equal(requests.length, 0);
  handler = (_, response) => response.end("ok");
  await call("files_get_content", { path: "docs/a b?.md" });
  assert.equal(requests[0]!.url, "/files/docs/a%20b%3F.md");
});

test("a redirect to another origin doesn't carry the API key", async () => {
  let seen: IncomingMessage | undefined;
  const elsewhere = await open((request, response) => {
    seen = request;
    response.end("moved");
  });
  requests = [];
  handler = (_, response) => response.writeHead(302, { location: `${elsewhere}/x` }).end();
  assert.equal(text(await call("files_get_content", { path: "a", "X-Trace": "t" })), "moved");
  assert.equal(requests[0]!.headers["x-api-key"], "s3cret");
  assert.equal(seen!.headers["x-api-key"], undefined);
  assert.equal(seen!.headers["x-trace"], "t");
  await assert.rejects(call("create_bulk", { body: [] }), /redirected this POST/);
});

test("retries rate limits, but never repeats a POST that may have run", async () => {
  requests = [];
  handler = (_, response) => (requests.length < 3 ? response.writeHead(429, { "retry-after": "0" }).end() : response.end("done"));
  assert.equal(text(await call("files_get_content", { path: "a" })), "done");
  assert.equal(requests.length, 3);
  requests = [];
  handler = (_, response) => response.writeHead(503).end();
  assert.equal((await call("create_bulk", { body: [] })).isError, true);
  assert.equal(requests.length, 1);
  requests = [];
  handler = (_, response) => response.writeHead(429, { "retry-after": "3600" }).end();
  assert.match(text(await call("files_get_content", { path: "a" })), /Retry after 3600/);
  assert.equal(requests.length, 1, "a long wait is reported, not slept through");
});

test("errors say what to do and never include the credential", async () => {
  handler = (_, response) => response.writeHead(401, { "content-type": "text/html" }).end("<style>x{}</style><h1>Nope</h1>");
  assert.match(text(await call("files_get_content", { path: "a" }, { KITCHEN_SINK_API_KEY: "" })), /Nope\n.*KITCHEN_SINK_API_KEY.*\.env/);
  assert.match(text(await call("files_get_content", { path: "a" })), /were rejected/);
  const unreachable = runtime.callTool(built.tool("files_get_content"), { path: "a" }, { env: { ...env, KITCHEN_SINK_BASE_URL: "http://127.0.0.1:1" } });
  await assert.rejects(unreachable, (error: Error) => /Could not reach 127\.0\.0\.1:1/.test(error.message) && !error.message.includes("s3cret"));
});

test("responses: next page, empty, binary, image", async () => {
  handler = (request, response) => response.writeHead(200, { "content-type": "application/json", link: `<http://x/files/a?ids=2>; rel="next", <http://x/?ids=9>; rel="last"` }).end("[1]");
  assert.match(text(await call("files_get_content", { path: "a", ids: [1] })), /^\[1\]\n\nMore results: call again with ids="2"\.$/);
  handler = (_, response) => response.writeHead(204).end();
  assert.match(text(await call("delete_nodes", { id: 1 })), /204/);
  handler = (_, response) => response.writeHead(200, { "content-type": "application/zip" }).end(Buffer.from([80, 75, 0, 255]));
  assert.match(text(await call("files_get_content", { path: "a" })), /4 bytes of application\/zip/);
  handler = (_, response) => response.writeHead(200, { "content-type": "image/png" }).end(Buffer.from([137, 80]));
  assert.equal((await call("files_get_content", { path: "a" })).content[0].type, "image");
});

test("large responses lose items, not validity", () => {
  const items = Array.from({ length: 100 }, (_, id) => ({ id, body: "x".repeat(300), avatar_url: "http://x", html_url: `http://x/${id}`, gone: null }));
  const { text: list, notes } = fit(items, 5000);
  const parsed = JSON.parse(list);
  assert.ok(list.length <= 5000 && parsed.length > 5);
  assert.deepEqual(Object.keys(parsed[0]), ["id", "body", "html_url"]);
  assert.ok(notes.includes(`showing the first ${parsed.length} of 100 items`));
  const wrapped = fit({ total: 100, items }, 5000);
  assert.equal(JSON.parse(wrapped.text).total, 100);
  assert.match(wrapped.notes.join(), /of 100 "items"/);
  assert.ok(JSON.parse(fit({ log: "y".repeat(90_000) }, 5000).text).log.length < 5000);
});
