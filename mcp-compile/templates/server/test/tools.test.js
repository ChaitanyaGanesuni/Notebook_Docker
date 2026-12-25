/**
 * Runs every tool through a real MCP client against a mock of the API on localhost.
 * Expected requests and mock responses are in test/fixtures, generated from the API's spec.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { api, createServer, tools } from "../src/server.js";

const fixtures = new URL("./fixtures/", import.meta.url);
let received; // the last request the mock API saw
let reply; // what the mock API answers with
let client;
const env = {};

const upstream = createHttpServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  received = { method: request.method, url: new URL(request.url, "http://mock"), headers: request.headers, body: Buffer.concat(chunks) };
  const body = reply.body === null ? "" : /json/.test(reply.contentType) ? JSON.stringify(reply.body) : String(reply.body);
  response.writeHead(reply.status, reply.contentType ? { "content-type": reply.contentType } : {});
  response.end([204, 304].includes(reply.status) ? undefined : body);
});

before(async () => {
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  env[api.baseUrlEnv] = `http://127.0.0.1:${upstream.address().port}/mock-base`;
  for (const scheme of Object.values(api.auth)) for (const name of scheme.env) env[name] = "test-credential";
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([createServer({ env }).connect(serverSide), client.connect(clientSide)]);
});
after(async () => {
  await client?.close();
  upstream.close();
});

const sorted = (pairs) => pairs.map(([key, value]) => `${key}=${value}`).sort();

async function parseBody(type) {
  if (type === undefined) return received.body.length ? received.body.toString() : undefined;
  if (type === "json") return JSON.parse(received.body.toString());
  if (type === "form") return sorted([...new URLSearchParams(received.body.toString())]);
  if (type === "multipart") {
    const form = await new Response(received.body, { headers: { "content-type": received.headers["content-type"] } }).formData();
    const read = async ([key, value]) => [key, typeof value === "string" ? value : Buffer.from(await value.arrayBuffer()).toString("base64")];
    return sorted(await Promise.all([...form].map(read)));
  }
  return received.body.toString(type === "binary" ? "base64" : "utf8");
}

test("lists every tool with a description and schema", async () => {
  const listed = (await client.listTools()).tools;
  assert.deepEqual(listed.map((tool) => tool.name).sort(), tools.map((tool) => tool.name).sort());
  for (const tool of listed) assert.ok(tool.description?.length > 10, `${tool.name} needs a description`);
});

const text = (result) => result.content.map((item) => item.text ?? "").join("\n");

for (const file of readdirSync(fixtures).filter((name) => name.endsWith(".json"))) {
  const { tool: name, cases } = JSON.parse(readFileSync(new URL(file, fixtures), "utf8"));
  const tool = tools.find((item) => item.name === name);
  if (!tool) continue; // its file was deleted from tools/

  for (const { name: caseName, args, request, response } of cases) {
    test(`${name} sends ${request.method} ${tool.request.path} (${caseName})`, async () => {
      received = undefined;
      reply = response;
      const result = await client.callTool({ name, arguments: args });
      assert.ok(!result.isError, text(result));
      assert.equal(received.method, request.method);
      assert.equal(decodeURIComponent(received.url.pathname), `/mock-base${request.path}`);
      const authQuery = new Set(Object.values(api.auth).filter((scheme) => scheme.kind === "query").map((scheme) => scheme.name));
      const query = [...received.url.searchParams].filter(([key, value]) => !(authQuery.has(key) && value === "test-credential"));
      assert.deepEqual(sorted(query), sorted(request.query));
      for (const [header, value] of Object.entries(request.headers)) assert.ok(received.headers[header]?.includes(value), `${header} header`);
      const expectedBody = ["form", "multipart"].includes(request.bodyType) ? sorted(request.body) : request.body;
      assert.deepEqual(await parseBody(request.bodyType), expectedBody);
      if (tool.request.security.length) assert.match(JSON.stringify([received.headers, received.url.search]), /test-credential|Basic dGVzd/, "credentials are sent");
      if (typeof response.body === "string" && response.body) assert.ok(text(result).includes(response.body.slice(0, 50)));
    });
  }

  if (tool.inputSchema.required?.length) {
    test(`${name} rejects a call without its required arguments`, async () => {
      received = undefined;
      const result = await client.callTool({ name, arguments: {} });
      assert.equal(result.isError, true);
      assert.equal(received, undefined, "nothing should reach the API");
    });
  }
}

test("an API error becomes a tool error the model can read", async () => {
  const file = readdirSync(fixtures).find((name) => name.endsWith(".json") && existsSync(new URL(`../tools/${name}`, import.meta.url)) && JSON.parse(readFileSync(new URL(name, fixtures), "utf8")).cases.length);
  if (!file) return;
  const { tool, cases } = JSON.parse(readFileSync(new URL(file, fixtures), "utf8"));
  reply = { status: 404, contentType: "application/json", body: { message: "no such thing" } };
  const result = await client.callTool({ name: tool, arguments: cases[0].args });
  assert.equal(result.isError, true);
  assert.match(text(result), /404[\s\S]*no such thing/);
});
