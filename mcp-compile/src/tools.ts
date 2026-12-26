import { AjvJsonSchemaValidator } from "@modelcontextprotocol/client/validators/ajv";
import { requestSchema, responseSchema, sample, slim, stepNote } from "./schema.ts";
import { clip, snake } from "./text.ts";
import type { Api, BodyBinding, CompiledTool, Dict, ExpectedRequest, Operation, ParamBinding, TestCase, Tool } from "./types.ts";

/** Claude Code and Cursor both prepend the server name and cap the total near 60, so leave them room. */
export const MAX_NAME = 48;
const BASE64: Dict = { type: "string", contentEncoding: "base64", examples: ["aGVsbG8="] };
/** Property names the Claude API accepts in a tool schema. */
const SAFE_ARG = /^[a-zA-Z0-9_.-]{1,64}$/;

export function isValid(schema: Dict, value: unknown): string | undefined {
  try {
    const result = new AjvJsonSchemaValidator().getValidator(schema)(value);
    return result.valid ? undefined : (result.errorMessage ?? "invalid");
  } catch (error) {
    return (error as Error).message;
  }
}

/** Deterministic tool name: from the operationId when it reads like one, else from the method and path. */
export function defaultName(op: Operation): string {
  const id = snake(op.operationId ?? "").replace(/_using_(get|post|put|delete|patch)(_\d+)?$/, "");
  if (id && id.length <= MAX_NAME && !/^(get|post|put|patch|delete|operation|op|api)?_?\d*$/.test(id) && !/_(get|post|put|patch|delete)$/.test(id)) return id;
  const segments = op.path.split("?")[0]!.split("/").filter((part) => part && !/^(api|rest|v\d+(\.\d+)?)$/i.test(part));
  const nouns = segments.filter((part) => !part.includes("{")).map(snake);
  const endsWithId = segments.at(-1)?.includes("{") ?? false;
  const verb = { GET: endsWithId ? "get" : "list", POST: "create", PUT: "update", PATCH: "update", DELETE: "delete" }[op.method] ?? op.method.toLowerCase();
  return [verb, ...(nouns.length ? nouns : [snake(op.summary) || "root"])].join("_");
}

/** Prefix with the service, fit the length limit, and make unique. */
export function uniqueName(slug: string, name: string, taken: Set<string>): string {
  const bare = snake(name).replace(new RegExp(`^${slug}_`), "") || "call";
  const fit = (suffix: string) => `${slug}_${bare}`.slice(0, MAX_NAME - suffix.length).replace(/_+$/, "") + suffix;
  let result = fit("");
  for (let i = 2; taken.has(result); i++) result = fit(`_${i}`);
  taken.add(result);
  return result;
}

function bodyType(contentType: string): BodyBinding["type"] {
  if (/json/.test(contentType) || contentType === "*/*") return "json";
  if (/x-www-form-urlencoded/.test(contentType)) return "form";
  if (/multipart/.test(contentType)) return "multipart";
  return /^text\/|xml|yaml|javascript|graphql/.test(contentType) ? "text" : "binary";
}

export function buildTool(api: Api, op: Operation, name: string): { tool: Tool; loosened: boolean } {
  const properties: Dict = {};
  const required: string[] = [];
  const params: ParamBinding[] = [];
  let loosened = false;

  /** API names like `filter[status]` or `$top` aren't legal argument names, and body fields can shadow params. */
  const argName = (wanted: string, fallbackPrefix: string): string => {
    let arg = SAFE_ARG.test(wanted) ? wanted : wanted.replace(/[^a-zA-Z0-9_.-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "arg";
    if (arg in properties) arg = `${fallbackPrefix}_${arg}`.slice(0, 60);
    for (let i = 2; arg in properties; i++) arg = `${arg.replace(/_\d+$/, "")}_${i}`;
    return arg;
  };

  for (const param of op.params) {
    const converted = requestSchema(api.doc, param.schema, 4000);
    loosened ||= converted.loosened;
    const arg = argName(param.name, param.in);
    const description = param.description ? [param.description, stepNote(param.schema.multipleOf)].filter(Boolean).join(" ") : converted.schema.description;
    properties[arg] = { ...converted.schema, ...(description ? { description } : {}) };
    if (param.required) required.push(arg);
    const { style, explode, multiSegment } = param;
    params.push({
      arg,
      name: param.name,
      in: param.in,
      ...(style ? { style } : {}),
      ...(explode === undefined ? {} : { explode }),
      ...(multiSegment ? { multiSegment } : {}),
    });
  }

  let body: BodyBinding | undefined;
  if (op.body) {
    const type = bodyType(op.body.contentType);
    const contentType = op.body.contentType.includes("*") ? "application/json" : op.body.contentType;
    const { schema, loosened: bodyLoosened } = type === "text" || type === "binary" ? { schema: { type: "string" } as Dict, loosened: false } : requestSchema(api.doc, op.body.schema);
    loosened ||= bodyLoosened;
    const flat = schema.type === "object" && schema.properties && !schema.anyOf && !schema.additionalProperties && Object.keys(schema.properties).length > 0;
    if (flat) {
      const fields: Dict = {};
      const example: Dict = schema.examples?.[0] ?? {};
      const deepFields: string[] = [];
      const fileFields: string[] = [];
      for (const [field, child] of Object.entries<Dict>(schema.properties)) {
        const arg = argName(field, "body");
        fields[arg] = field;
        properties[arg] = !child.examples && !child.enum && example[field] !== undefined ? { ...child, examples: [example[field]] } : child;
        // An optional body with required fields must not make the whole tool demand them.
        if (op.body.required && schema.required?.includes(field)) required.push(arg);
        if (op.body.encoding[field]?.style === "deepObject") deepFields.push(field);
        const raw = op.body.schema.properties?.[field];
        if (type === "multipart" && (raw?.format === "binary" || raw?.contentMediaType === "application/octet-stream")) {
          fileFields.push(field);
          properties[arg] = { ...BASE64, description: `${child.description ? `${child.description} ` : ""}Base64-encoded file content.` };
        }
      }
      body = { type, contentType, ...(op.body.required ? { required: true } : {}), fields, ...(deepFields.length ? { deepFields } : {}), ...(fileFields.length ? { fileFields } : {}) };
    } else {
      const arg = argName("body", "request");
      const fallback = type === "binary" ? "Base64-encoded content to upload." : `Request body (${contentType}).`;
      const example = type === "text" && typeof op.body.schema.example === "string" ? { examples: [op.body.schema.example] } : {};
      properties[arg] = { ...(type === "binary" ? BASE64 : schema), ...example, description: op.body.description || schema.description || fallback };
      if (op.body.required) required.push(arg);
      body = { type, contentType, arg };
    }
  }

  const method = op.method;
  const readOnly = method === "GET" || method === "HEAD" || method === "OPTIONS";
  return {
    loosened,
    tool: {
      name,
      title: clip(op.summary || op.key, 80),
      description: fallbackDescription(op),
      annotations: {
        readOnlyHint: readOnly,
        // PUT and PATCH overwrite existing data, so clients should confirm them like deletes.
        destructiveHint: ["DELETE", "PUT", "PATCH"].includes(method),
        idempotentHint: readOnly || method === "PUT" || method === "DELETE",
        openWorldHint: true,
      },
      inputSchema: { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false },
      request: {
        method,
        path: op.path,
        accept: op.response?.contentType || "application/json",
        ...(Object.keys(op.headers).length ? { headers: op.headers } : {}),
        params,
        ...(body ? { body } : {}),
        security: op.security.length ? op.security : Object.entries(api.auth).filter(([, scheme]) => scheme.inferred).map(([id]) => [id]),
      },
    },
  };
}

/** What the spec says, tidied. Used as-is with `--no-ai`, and whenever the model's answer is rejected. */
export function fallbackDescription(op: Operation): string {
  const summary = op.summary.replace(/\.$/, "");
  const detail = op.description && !op.description.startsWith(summary) ? `\n\n${op.description}` : op.description.slice(summary.length).replace(/^\.?\s*/, "\n\n");
  return clip(`${summary || op.key}.${detail}`.trim(), 800);
}

/** Request tests plus a mock response for each. Returns no cases when no valid arguments could be made up. */
export function buildCases(api: Api, op: Operation, tool: Tool, example?: Dict): TestCase[] {
  const schema = tool.inputSchema;
  const response = mockResponse(api, op);
  const cases: TestCase[] = [];
  const add = (name: string, args: Dict) => {
    if (cases.some((existing) => JSON.stringify(existing.args) === JSON.stringify(args))) return;
    cases.push({ name, args, request: expectedRequest(tool, args), response });
  };

  if (example && !isValid(schema, example)) add("example", example);
  const minimal = sample(schema, { full: false });
  if (!isValid(schema, minimal)) add("required arguments", minimal);
  // Fill every argument, leaving out optional ones we can't produce a valid value for.
  const full = sample(schema, { full: true });
  for (const arg of Object.keys(full)) {
    if (!schema.required?.includes(arg) && isValid(schema.properties[arg], full[arg])) delete full[arg];
  }
  if (!isValid(schema, full)) add("all arguments", full);
  return cases;
}

function mockResponse(api: Api, op: Operation): TestCase["response"] {
  const { status = 200, contentType = "application/json", schema, example } = op.response ?? {};
  if (!contentType) return { status, contentType: "", body: null };
  const json = /json/.test(contentType);
  const body = example ?? (schema ? sample(responseSchema(api.doc, schema), { full: true }) : json ? { ok: true } : "example response");
  return { status, contentType, body: json || typeof body === "string" ? body : JSON.stringify(body) };
}

/**
 * The HTTP request a call should produce, worked out here independently of the runtime in
 * `templates/server/src/request.js`. The generated tests compare the two, so a bug in either one shows up.
 */
export function expectedRequest(tool: Tool, args: Dict): ExpectedRequest {
  const query: [string, string][] = [];
  const headers: Record<string, string> = {};
  let path = tool.request.path;
  const str = (value: unknown) => (typeof value === "object" ? JSON.stringify(value) : String(value));

  const deep = (key: string, value: unknown): [string, string][] => {
    if (Array.isArray(value)) return value.flatMap((item, index) => deep(`${key}[${index}]`, item));
    if (typeof value === "object" && value !== null) return Object.entries(value).flatMap(([name, item]) => deep(`${key}[${name}]`, item));
    return [[key, str(value)]];
  };
  const spread = (name: string, value: any, style = "form", explode = style === "form"): [string, string][] => {
    if (typeof value !== "object" || value === null) return [[name, str(value)]];
    if (style === "deepObject") return deep(name, value);
    if (Array.isArray(value)) {
      if (explode) return value.map((item) => [name, str(item)]);
      return [[name, value.map(str).join(style === "pipeDelimited" ? "|" : style === "spaceDelimited" ? " " : ",")]];
    }
    if (explode) return Object.entries(value).map(([key, item]) => [key, str(item)]);
    return [[name, Object.entries(value).flat().map(str).join(",")]];
  };

  for (const param of tool.request.params) {
    const value = args[param.arg];
    if (value === undefined) continue;
    const joined = Array.isArray(value) ? value.map(str).join(",") : str(value);
    if (param.in === "path") path = path.replace(`{${param.name}}`, () => joined);
    else if (param.in === "query") query.push(...spread(param.name, value, param.style, param.explode));
    else if (param.in === "header") headers[param.name.toLowerCase()] = joined;
    else headers.cookie = [headers.cookie, `${param.name}=${encodeURIComponent(joined)}`].filter(Boolean).join("; ");
  }
  // Postman and RPC-style paths can carry a fixed query string.
  const [pathname = "", fixed] = path.split("?", 2);
  if (fixed) query.unshift(...new URLSearchParams(fixed));

  const expected: ExpectedRequest = { method: tool.request.method, path: pathname, query, headers };
  const { body } = tool.request;
  if (!body) return expected;
  let value: any;
  if (body.arg) value = args[body.arg];
  else {
    value = {};
    for (const [arg, field] of Object.entries(body.fields ?? {})) if (args[arg] !== undefined) value[field] = args[arg];
    if (!Object.keys(value).length && !body.required) value = undefined;
  }
  if (value === undefined) return expected;
  expected.bodyType = body.type;
  if (body.type === "form") {
    expected.body = Object.entries(value).flatMap(([field, item]) =>
      body.deepFields?.includes(field) || (typeof item === "object" && item !== null && (!Array.isArray(item) || item.some((entry) => typeof entry === "object")))
        ? deep(field, item)
        : spread(field, item),
    );
  } else if (body.type === "multipart") {
    expected.body = Object.entries(value).flatMap(([field, item]) => (Array.isArray(item) ? item.map((entry) => [field, str(entry)]) : [[field, str(item)]]));
  } else expected.body = value;
  return expected;
}
