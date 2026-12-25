import { clip, plain, slugify, snake } from "../text.ts";
import { type Api, type AuthScheme, type Body, type Dict, type Operation, type Param, UserError } from "../types.ts";
import type { LoadOptions } from "./openapi.ts";

export const isPostman = (doc: Dict) => Array.isArray(doc.item) && Boolean(doc.info);

/** Headers whose value is probably a live credential. Never copied into generated files. */
const SECRET = /auth|token|api[-_]?key|secret|cookie|session|password|signature/i;
const text = (value: any): string => (typeof value === "string" ? value : typeof value?.content === "string" ? value.content : "");

/** Infer a schema from an example value: the only type information a collection carries. */
export function inferSchema(value: unknown, depth = 0): Dict {
  if (value === null || depth > 6) return {};
  if (Array.isArray(value)) return { type: "array", items: value.length ? inferSchema(value[0], depth + 1) : {} };
  if (typeof value === "object") {
    const properties: Dict = {};
    for (const [key, child] of Object.entries(value)) {
      const schema = inferSchema(child, depth + 1);
      if (SECRET.test(key)) delete schema.example;
      properties[key] = schema;
    }
    return { type: "object", properties };
  }
  if (typeof value === "number") return { type: Number.isInteger(value) ? "integer" : "number", example: value };
  if (typeof value === "string" && /^\{\{.*\}\}$/.test(value)) return { type: "string" };
  return { type: typeof value, example: value };
}

export function loadPostman(doc: Dict, source: string, { slug, warn }: LoadOptions): Api {
  const title = plain(doc.info.name) || "API";
  const prefix = (slug ?? slugify(title)).toUpperCase();
  const variables = new Map<string, string>();
  for (const variable of doc.variable ?? []) {
    if (variable?.key && variable.value !== undefined && variable.value !== "") variables.set(variable.key, String(variable.value));
  }
  const substitute = (value: string) => value.replace(/\{\{([^{}]+)\}\}/g, (whole, name) => variables.get(name.trim()) ?? whole);

  const auth: Record<string, AuthScheme> = {};
  /** Collection auth block → scheme id. Only the scheme is read, never the stored credential. */
  const readAuth = (block: any): string | undefined => {
    if (!block?.type || block.type === "noauth") return undefined;
    if (block.type === "basic") {
      auth.basic = { kind: "basic", env: [`${prefix}_USERNAME`, `${prefix}_PASSWORD`] };
      return "basic";
    }
    if (block.type === "apikey") {
      const fields = Array.isArray(block.apikey) ? Object.fromEntries(block.apikey.map((item: any) => [item.key, item.value])) : (block.apikey ?? {});
      auth.apiKey = { kind: fields.in === "query" ? "query" : "header", name: String(fields.key ?? "X-API-Key"), env: [`${prefix}_API_KEY`] };
      return "apiKey";
    }
    if (block.type !== "bearer" && block.type !== "oauth2" && block.type !== "jwt") warn(`Postman auth type "${block.type}" isn't supported; treating it as a bearer token.`);
    auth.bearer = { kind: "bearer", env: [`${prefix}_TOKEN`] };
    return "bearer";
  };

  const operations = new Map<string, Operation>();
  const origins = new Map<string, number>();
  let duplicates = 0;

  const readRequest = (item: Dict, tag: string, inheritedAuth: string | undefined) => {
    const request: Dict = typeof item.request === "string" ? { url: item.request, method: "GET" } : item.request;
    const url: Dict = typeof request.url === "string" ? { raw: request.url } : (request.url ?? {});
    const raw = substitute(String(url.raw ?? [].concat(url.host ?? []).join(".") + "/" + [].concat(url.path ?? []).join("/")));
    if (!raw) return;
    const [withoutHash = ""] = raw.split("#");
    const [address = "", queryString = ""] = withoutHash.split("?", 2);
    const match = /^(?:(https?:\/\/[^/]+)|(\{\{[^{}]+\}\})|([^/]*))(\/.*)?$/i.exec(address);
    const origin = match?.[1] ?? (match?.[3] && match[3].includes(".") ? `https://${match[3]}` : "");
    if (origin) origins.set(origin, (origins.get(origin) ?? 0) + 1);

    const params: Param[] = [];
    const pathDocs = new Map<string, Dict>((url.variable ?? []).map((variable: Dict) => [variable.key, variable]));
    const route = (match?.[4] ?? "/")
      .split("/")
      .map((segment) => {
        const name = /^:(.+)$/.exec(segment)?.[1] ?? /^\{\{(.+)\}\}$/.exec(segment)?.[1];
        if (!name) return segment.replace(/\{\{([^{}]+)\}\}/g, (_, inner) => {
          params.push({ name: inner, in: "path", required: true, description: "", schema: { type: "string" } });
          return `{${inner}}`;
        });
        const docs = pathDocs.get(name);
        const example = docs?.value && !/\{\{/.test(docs.value) ? { example: String(docs.value) } : {};
        params.push({ name, in: "path", required: true, description: plain(text(docs?.description)), schema: { type: "string", ...example } });
        return `{${name}}`;
      })
      .join("/");

    const query: Dict[] = Array.isArray(url.query)
      ? url.query
      : [...new URLSearchParams(queryString)].map(([key, value]) => ({ key, value }));
    for (const entry of query) {
      if (!entry?.key || params.some((param) => param.in === "query" && param.name === entry.key)) continue;
      if (SECRET.test(entry.key)) {
        auth[entry.key] ??= { kind: "query", name: entry.key, env: [`${prefix}_${snake(entry.key).toUpperCase()}`] };
        continue;
      }
      const value = substitute(String(entry.value ?? ""));
      const example = value && !/\{\{/.test(value) ? { example: value } : {};
      params.push({ name: entry.key, in: "query", required: false, description: plain(text(entry.description)), schema: { type: "string", ...example } });
    }

    const headers: Record<string, string> = {};
    let requestAuth = request.auth ? readAuth(request.auth) : inheritedAuth;
    let contentType = "";
    for (const header of Array.isArray(request.header) ? request.header : []) {
      if (!header?.key || header.disabled) continue;
      const value = substitute(String(header.value ?? ""));
      if (/^content-type$/i.test(header.key)) contentType = value.split(";")[0]!.trim();
      else if (/^(accept|user-agent|host|content-length)$/i.test(header.key)) continue;
      else if (/^authorization$/i.test(header.key)) requestAuth ??= readAuth({ type: /^basic/i.test(value) ? "basic" : "bearer" });
      else if (SECRET.test(header.key)) {
        const id = snake(header.key);
        auth[id] ??= { kind: "header", name: header.key, env: [`${prefix}_${id.replace(/^x_/, "").toUpperCase()}`] };
        requestAuth ??= id;
      } else if (/\{\{/.test(value)) {
        params.push({ name: header.key, in: "header", required: false, description: plain(text(header.description)), schema: { type: "string" } });
      } else headers[header.key] = value;
    }

    const method = String(request.method ?? "GET").toUpperCase();
    const name = plain(item.name ?? "");
    let key = `${method} ${route}`;
    if (operations.has(key)) {
      // Collections often save one endpoint several times. Same name means a true repeat; otherwise keep both.
      if ([...operations.values()].some((op) => op.method === method && op.path === route && op.summary === name)) {
        duplicates++;
        return;
      }
      key = `${key} (${name})`;
    }
    const responses: Dict[] = Array.isArray(item.response) ? item.response : [];
    const saved = responses.find((response) => response?.code >= 200 && response.code < 300);
    let example: unknown;
    try {
      example = saved?.body ? JSON.parse(saved.body) : undefined;
    } catch {
      example = saved?.body;
    }
    operations.set(key, {
      key,
      operationId: undefined,
      method,
      path: route,
      tag: tag || "default",
      summary: name || `${method} ${route}`,
      description: clip(plain(text(request.description) || text(item.description)), 1500),
      deprecated: false,
      params,
      body: method === "GET" || method === "HEAD" ? undefined : readBody(request.body, contentType, substitute),
      response: { status: saved?.code ?? 200, contentType: typeof example === "string" ? "text/plain" : "application/json", example },
      security: requestAuth ? [[requestAuth]] : [],
      headers,
    });
  };

  const walk = (items: any[], tag: string, inheritedAuth: string | undefined) => {
    for (const item of items) {
      if (Array.isArray(item?.item)) walk(item.item, plain(item.name) || tag, item.auth ? readAuth(item.auth) : inheritedAuth);
      else if (item?.request) readRequest(item, tag, inheritedAuth);
    }
  };
  walk(doc.item, "", readAuth(doc.auth));
  if (!operations.size) throw new UserError("The Postman collection has no requests.");
  if (duplicates) warn(`Skipped ${duplicates} repeated request${duplicates > 1 ? "s" : ""} in the collection.`);

  const ranked = [...origins].sort((a, b) => b[1] - a[1]);
  if (ranked.length > 1) warn(`The collection uses ${ranked.length} hosts; all tools will call ${ranked[0]![0]}.`);
  // Secrets found on individual requests apply wherever no other auth was declared.
  const queryKeys = Object.keys(auth).filter((id) => auth[id]!.kind === "query" && id !== "apiKey");
  if (queryKeys.length) for (const op of operations.values()) if (!op.security.length) op.security = [queryKeys];
  return {
    title,
    version: "1.0.0",
    description: clip(plain(text(doc.info.description)), 1500),
    baseUrl: ranked[0]?.[0] ?? "",
    source,
    auth,
    operations: [...operations.values()],
    doc: {},
  };
}

function readBody(body: any, contentType: string, substitute: (value: string) => string): Body | undefined {
  if (!body?.mode) return undefined;
  const make = (type: string, schema: Dict): Body => ({ contentType: type, required: true, description: "", schema, encoding: {} });
  if (body.mode === "raw") {
    const raw = substitute(String(body.raw ?? ""));
    if (!raw.trim()) return undefined;
    // Unquoted template variables make otherwise valid JSON unparseable.
    for (const candidate of [raw, raw.replace(/([:[,]\s*)(\{\{[^{}]+\}\})/g, '$1"$2"')]) {
      try {
        const value = JSON.parse(candidate);
        if (typeof value === "object" && value !== null) return make("application/json", inferSchema(value));
      } catch {}
    }
    const type = contentType || (body.options?.raw?.language === "xml" ? "application/xml" : "text/plain");
    return make(type, { type: "string", example: raw.length < 500 ? raw : undefined });
  }
  if (body.mode === "graphql") {
    return make("application/json", {
      type: "object",
      properties: {
        query: { type: "string", description: "GraphQL document", example: body.graphql?.query },
        variables: { type: "object", description: "GraphQL variables", additionalProperties: true },
      },
      required: ["query"],
    });
  }
  if (body.mode === "urlencoded" || body.mode === "formdata") {
    const properties: Dict = {};
    for (const entry of body[body.mode] ?? []) {
      if (!entry?.key) continue;
      const value = substitute(String(entry.value ?? ""));
      properties[entry.key] = {
        type: "string",
        ...(entry.type === "file" ? { format: "binary" } : {}),
        ...(value && !/\{\{/.test(value) && !SECRET.test(entry.key) ? { example: value } : {}),
        description: plain(text(entry.description)),
      };
    }
    return make(body.mode === "formdata" ? "multipart/form-data" : "application/x-www-form-urlencoded", { type: "object", properties });
  }
  return undefined;
}
