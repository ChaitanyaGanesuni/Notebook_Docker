import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { test } from "node:test";
import { isGrounded, readPage, specCandidates } from "../src/load/docs.ts";
import { proxyHint } from "../src/load/fetch.ts";
import { loadApi } from "../src/load/index.ts";
import { requestSchema, sample } from "../src/schema.ts";
import { clip, plain, slugify, snake } from "../src/text.ts";
import { build, cleanup, load, tempDir } from "./helpers.ts";

test("names and text", () => {
  assert.equal(snake("getPetByID"), "get_pet_by_id");
  assert.equal(slugify("GitHub v3 REST API"), "github");
  assert.equal(slugify("Swagger Petstore - OpenAPI 3.0"), "petstore");
  assert.equal(slugify("API"), "api");
  assert.equal(plain("<p>See [docs](http://x) &amp; <code>id</code></p>"), "See docs & id");
  assert.equal(clip("One sentence here. Another that is long.", 25), "One sentence here.");
});

test("OpenAPI: refs, server variables, auth and awkward parameters", async () => {
  const { tool, api } = await build("kitchen-sink.yaml");
  assert.equal(api.baseUrl, "https://eu.sink.test/api");
  assert.deepEqual(api.auth.key, { kind: "header", name: "X-API-Key", env: ["KITCHEN_SINK_API_KEY"] });

  const file = tool("files_get_content");
  assert.deepEqual(Object.keys(file.inputSchema.properties), ["path", "filter_status", "ids", "created", "X-Trace", "session"], "Authorization is not an argument; names are API-safe");
  assert.equal(file.request.params[1]!.name, "filter[status]");

  const put = tool("update_nodes");
  assert.deepEqual(put.inputSchema.required, ["id", "body_id", "name"], "body id doesn't shadow the path id; readOnly fields are gone");
  assert.equal(put.inputSchema.properties.id.exclusiveMinimum, 0);
  assert.deepEqual(put.inputSchema.properties.name.type, ["string", "null"]);
  assert.equal(put.inputSchema.properties.name.pattern, undefined, "a pattern the validator would crash on is dropped");
  assert.equal(put.annotations.destructiveHint, true);
  assert.deepEqual(tool("delete_nodes").request.security, [], "security: [] means public");
  assert.equal(tool("create_bulk").request.body!.arg, "body", "an array body stays one argument");
  assert.deepEqual(tool("create_upload").request.body!.fileFields, ["file"]);
});

test("recursive schemas terminate, and samples satisfy them", () => {
  const doc = { components: { schemas: { Tree: { type: "object", required: ["kids"], properties: { kids: { type: "array", minItems: 1, items: { $ref: "#/components/schemas/Tree" } } } } } } };
  const { schema, loosened } = requestSchema(doc, { $ref: "#/components/schemas/Tree" });
  assert.ok(loosened);
  assert.ok(JSON.stringify(schema).length < 5000);
  assert.deepEqual(Object.keys(sample(schema, { full: true })), ["kids"]);
});

test("allOf merges and oneOf relaxes to anyOf", () => {
  const { schema } = requestSchema({}, {
    allOf: [{ type: "object", required: ["a"], properties: { a: { type: "string" } }, additionalProperties: false }, { type: "object", properties: { b: { oneOf: [{ type: "string" }, { type: "integer" }] } } }],
  });
  assert.deepEqual(Object.keys(schema.properties), ["a", "b"]);
  assert.equal(schema.additionalProperties, undefined);
  assert.equal(schema.properties.b.anyOf.length, 2);
});

test("a fractional multipleOf is explained, not enforced", () => {
  const { schema } = requestSchema({}, { type: "object", properties: { lat: { type: "number", description: "Latitude.", multipleOf: 0.0001 }, count: { type: "integer", multipleOf: 5 } } });
  assert.deepEqual(schema.properties.lat, { type: "number", description: "Latitude. Multiple of 0.0001." });
  assert.equal(schema.properties.count.multipleOf, 5);
});

test("credentials are optional when the spec also allows a bare User-Agent or nothing", async () => {
  const load = async (security: object[]) => {
    const file = path.join(tempDir(), "spec.json");
    writeFileSync(file, JSON.stringify({
      openapi: "3.1.0", info: { title: "Open", version: "1" }, servers: [{ url: "https://open.test" }], security,
      components: { securitySchemes: { agent: { type: "apiKey", in: "header", name: "User-Agent" }, key: { type: "apiKey", in: "header", name: "API-Key" }, cert: { type: "mutualTLS" } } },
      paths: { "/x": { get: { responses: { 200: {} } } } },
    }));
    return (await loadApi(file, { claude: undefined, warn() {}, progress() {} })).api.operations[0]!.security;
  };
  assert.deepEqual(await load([{ agent: [] }, { key: [] }]), [["key"], []]);
  assert.deepEqual(await load([{}, { key: [] }]), [["key"], []]);
  assert.deepEqual(await load([{ agent: [], key: [] }]), [["key"]], "both together still need the key");
  assert.deepEqual(await load([{ cert: [] }, { key: [] }]), [["key"]], "a scheme we can't do isn't the same as none");
  assert.deepEqual(await load([{ agent: [] }]), []);
});

test("Swagger 2.0 becomes the same thing", async () => {
  const dir = tempDir();
  const file = path.join(dir, "swagger.json");
  writeFileSync(file, JSON.stringify({
    swagger: "2.0", info: { title: "Legacy", version: "1" }, host: "legacy.test", basePath: "/v1", schemes: ["http", "https"],
    securityDefinitions: { basic: { type: "basic" } }, security: [{ basic: [] }],
    definitions: { Item: { type: "object", properties: { name: { type: "string" } } } },
    paths: {
      "/items": {
        get: { parameters: [{ name: "tags", in: "query", type: "array", items: { type: "string" }, collectionFormat: "pipes" }], responses: { 200: { schema: { type: "array", items: { $ref: "#/definitions/Item" } } } } },
        post: { parameters: [{ name: "item", in: "body", required: true, schema: { $ref: "#/definitions/Item" } }], responses: { 201: {} } },
      },
      "/photos": { post: { parameters: [{ name: "photo", in: "formData", type: "file", required: true }], responses: { 200: {} } } },
    },
  }));
  const { api } = await loadApi(file, { claude: undefined, warn() {}, progress() {} });
  assert.equal(api.baseUrl, "https://legacy.test/v1");
  assert.deepEqual(api.auth.basic!.env, ["LEGACY_USERNAME", "LEGACY_PASSWORD"]);
  const [list, create, photo] = api.operations;
  assert.equal(list!.params[0]!.style, "pipeDelimited");
  assert.equal(create!.body!.schema.$ref, "#/components/schemas/Item");
  assert.equal(photo!.body!.contentType, "multipart/form-data");
});

test("Postman: folders, variables, auth, and no leaked secrets", async () => {
  const { dir, api, tools, warnings } = await build("collection.json");
  assert.equal(api.baseUrl, "https://api.acme.test");
  assert.deepEqual(api.operations.map((op) => op.key), ["GET /v1/orders/{order_id}", "POST /v1/orders", "GET /v1/search"]);
  assert.equal(warnings.length, 1, "the repeated request is reported");
  const create = tools.find(({ op }) => op.method === "POST")!.tool;
  assert.deepEqual(Object.keys(create.inputSchema.properties), ["sku", "quantity", "password"]);
  assert.deepEqual(create.request.headers, { "X-Version": "2024-01" });
  assert.equal(api.auth.bearer!.kind, "bearer");
  const { readdirSync } = await import("node:fs");
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) assert.doesNotMatch(readFileSync(path.join(entry.parentPath, entry.name), "utf8"), /LEAKED/, entry.name);
  }
});

test("docs pages: finds the spec behind common renderers", () => {
  const page = "https://docs.acme.test/reference/";
  assert.deepEqual(specCandidates('<redoc spec-url="../openapi.yaml">', page), ["https://docs.acme.test/openapi.yaml"]);
  assert.deepEqual(specCandidates('SwaggerUIBundle({ url: "/v3/spec", dom_id: "#ui" })', page), ["https://docs.acme.test/v3/spec"]);
  assert.deepEqual(specCandidates('<a href="https://cdn.test/acme-openapi.json">Download</a>', page), ["https://cdn.test/acme-openapi.json"]);
});

test("docs pages: keeps tables readable and invented endpoints out", () => {
  const { text, links } = readPage("<title>T</title><nav>menu</nav><main><h1>Users</h1><table><tr><td>id</td><td>string</td></tr></table><pre>GET /users/:id/posts</pre></main><a href='/b#x'>b</a><a href='https://other.test/'>o</a>", "https://a.test/docs");
  assert.match(text, /id \| ?string/);
  assert.doesNotMatch(text, /menu/);
  assert.deepEqual(links, ["https://a.test/b"]);
  assert.ok(isGrounded("/users/{user_id}/posts", text));
  assert.ok(!isGrounded("/users/{user_id}/payments", text));
});

test("a remote spec can't make us read local files or other origins", async () => {
  const requested: string[] = [];
  const server = createServer((request, response) => {
    requested.push(request.url!);
    const shared = { Pet: { type: "object", properties: { name: { type: "string" } } } };
    response.end(JSON.stringify(request.url === "/shared.json" ? shared : {
      openapi: "3.1.0", info: { title: "Remote", version: "1" },
      paths: { "/pets": { post: { requestBody: { content: { "application/json": { schema: { type: "object", properties: { pet: { $ref: "shared.json#/Pet" }, a: { $ref: "file:///etc/passwd" }, b: { $ref: "http://169.254.169.254/latest#/x" } } } } } }, responses: {} } } },
    }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanup(() => server.close());
  const warnings: string[] = [];
  const { api } = await loadApi(`http://127.0.0.1:${(server.address() as { port: number }).port}/openapi.json`, { claude: undefined, warn: (message) => warnings.push(message), progress() {} });
  assert.deepEqual(requested, ["/openapi.json", "/shared.json"]);
  assert.equal(warnings.length, 2);
  const { schema } = requestSchema(api.doc, api.operations[0]!.body!.schema);
  assert.deepEqual(schema.properties.pet.properties, { name: { type: "string" } });
});

test("an ignored proxy is named as the cause", () => {
  assert.match(proxyHint({ HTTPS_PROXY: "http://proxy:8080" }, false), /NODE_USE_ENV_PROXY=1/);
  assert.equal(proxyHint({ HTTPS_PROXY: "http://proxy:8080", NODE_USE_ENV_PROXY: "1" }, false), "");
  assert.equal(proxyHint({ HTTPS_PROXY: "http://proxy:8080" }, true), "");
  assert.equal(proxyHint({}, false), "");
});

test("unusable sources explain themselves", async () => {
  await assert.rejects(load("missing.json"), /No such file/);
  await assert.rejects(load("../../package.json"), /isn't an OpenAPI\/Swagger spec or a Postman collection/);
});
