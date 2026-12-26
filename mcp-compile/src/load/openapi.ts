import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { clip, plain, slugify, snake } from "../text.ts";
import { type Api, type AuthScheme, type Body, type Dict, type Operation, type Param, UserError } from "../types.ts";
import { fetchText, isUrl } from "./fetch.ts";

const METHODS = ["get", "put", "post", "delete", "patch", "head", "options"];
const isObject = (value: unknown): value is Dict => typeof value === "object" && value !== null && !Array.isArray(value);

/** Parse JSON or YAML; undefined when the text is neither or isn't an object. */
export function parseDocument(text: string): Dict | undefined {
  const start = text.trimStart()[0];
  if (start === "<") return undefined;
  try {
    const value = start === "{" ? JSON.parse(text) : parseYaml(text, { maxAliasCount: 1000, logLevel: "silent" });
    return isObject(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export const isOpenApi = (doc: Dict) => Boolean((doc.openapi || doc.swagger) && (doc.paths || doc.webhooks));

/** Resolve a local JSON pointer such as `#/components/schemas/Pet`. */
export function resolveRef(doc: Dict, ref: string): any {
  if (!ref.startsWith("#")) return undefined;
  let node: any = doc;
  for (const part of ref.slice(1).split("/").filter(Boolean)) {
    let key = part;
    try {
      key = decodeURIComponent(part);
    } catch {}
    node = node?.[key.replace(/~1/g, "/").replace(/~0/g, "~")];
  }
  return node;
}

/** Follow `$ref` chains on parameters, bodies, responses and path items. */
function deref(doc: Dict, node: any): any {
  for (let hops = 0; isObject(node) && typeof node.$ref === "string" && hops < 20; hops++) node = resolveRef(doc, node.$ref);
  return node;
}

/**
 * Pull multi-file specs into one document: every external `$ref` is loaded into `x-external` and rewritten to
 * a local pointer. A spec fetched over HTTP may only reference its own origin, never local files, so a hostile
 * spec can't read from this machine or its network.
 */
export async function bundleExternalRefs(root: Dict, location: string, warn: (message: string) => void): Promise<void> {
  const external: Dict = {};
  const keys = new Map<string, string>([[location, ""]]);

  const load = async (target: string): Promise<Dict | undefined> => {
    const text = isUrl(target) ? (await fetchText(target, { optional: true }))?.text : await readFile(target, "utf8").catch(() => undefined);
    return text === undefined ? undefined : parseDocument(text);
  };

  const resolveLocation = (base: string, file: string): string | undefined => {
    if (isUrl(base)) {
      const url = new URL(file, base);
      return url.origin === new URL(base).origin ? url.href : undefined;
    }
    return isUrl(file) ? file : path.resolve(path.dirname(base), decodeURIComponent(file));
  };

  const visit = async (doc: Dict, base: string, prefix: string): Promise<void> => {
    const refs: Dict[] = [];
    const seen = new Set<object>();
    const stack: unknown[] = [doc];
    while (stack.length) {
      const node = stack.pop();
      if (typeof node !== "object" || node === null || seen.has(node)) continue;
      seen.add(node);
      if (typeof (node as Dict).$ref === "string") refs.push(node as Dict);
      stack.push(...Object.values(node));
    }
    for (const node of refs) {
      const [file = "", pointer = ""] = (node.$ref as string).split("#", 2);
      if (!file) {
        if (prefix) node.$ref = `#${prefix}${pointer}`;
        continue;
      }
      const target = resolveLocation(base, file);
      if (!target) {
        warn(`Ignored $ref to another origin: ${clip(node.$ref, 100)}`);
        delete node.$ref;
        continue;
      }
      let key = keys.get(target);
      if (key === undefined) {
        key = `/x-external/${keys.size}`;
        keys.set(target, key);
        const loaded = await load(target);
        if (!loaded) warn(`Could not load $ref ${clip(node.$ref, 100)}`);
        external[key.split("/")[2]!] = loaded ?? {};
        if (loaded) await visit(loaded, target, key);
      }
      node.$ref = `#${key}${pointer}`;
    }
  };

  await visit(root, location, "");
  if (Object.keys(external).length) root["x-external"] = external;
}

/** Rewrite a Swagger 2.0 document as OpenAPI 3 so there is a single path through the compiler. */
export function upgradeSwagger2(doc: Dict): Dict {
  const moveRefs = (node: any, seen = new Set<object>()): void => {
    if (typeof node !== "object" || node === null || seen.has(node)) return;
    seen.add(node);
    if (typeof node.$ref === "string") {
      node.$ref = node.$ref
        .replace("#/definitions/", "#/components/schemas/")
        .replace("#/parameters/", "#/components/parameters/")
        .replace("#/responses/", "#/components/responses/");
    }
    Object.values(node).forEach((child) => moveRefs(child, seen));
  };
  moveRefs(doc);

  const collectionStyle: Dict = {
    csv: { style: "form", explode: false },
    ssv: { style: "spaceDelimited", explode: false },
    pipes: { style: "pipeDelimited", explode: false },
    multi: { style: "form", explode: true },
  };
  const upgradeParam = (param: Dict): Dict => {
    const { name, in: location, required, description, schema, collectionFormat, allowEmptyValue, ...rest } = param;
    const style = rest.type === "array" ? collectionStyle[collectionFormat ?? "csv"] : undefined;
    const upgraded = { name, in: location, required, description, schema: schema ?? rest };
    // `style: form` is only meaningful for query params; path and header arrays are always comma-joined.
    return location === "query" && style ? { ...upgraded, ...style } : upgraded;
  };
  const sharedParams: Dict = doc.parameters ?? {};
  const lookup = { components: { parameters: sharedParams } };

  const upgradeOperation = (op: Dict, pathParams: any[]): Dict => {
    const own = (op.parameters ?? []).map((param: any) => deref(lookup, param)).filter(isObject);
    const inherited = pathParams
      .map((param) => deref(lookup, param))
      .filter((param) => isObject(param) && !own.some((other: Dict) => other.name === param.name && other.in === param.in));
    const params: Dict[] = [...inherited, ...own];
    const consumes: string[] = op.consumes ?? doc.consumes ?? [];
    const produces: string[] = op.produces ?? doc.produces ?? ["application/json"];
    const body = params.find((param) => param.in === "body");
    const form = params.filter((param) => param.in === "formData");

    let requestBody: Dict | undefined;
    if (body) {
      const type = consumes.find((item) => /json/.test(item)) ?? consumes[0] ?? "application/json";
      requestBody = { required: body.required, description: body.description, content: { [type]: { schema: body.schema } } };
    } else if (form.length) {
      const hasFile = form.some((param) => param.type === "file");
      const properties: Dict = {};
      const encoding: Dict = {};
      for (const param of form) {
        const { schema, style, explode } = upgradeParam({ ...param, in: "query" });
        properties[param.name] =
          param.type === "file"
            ? { type: "string", format: "binary", description: param.description }
            : { ...schema, description: param.description };
        if (style) encoding[param.name] = { style, explode };
      }
      const type = hasFile || consumes.includes("multipart/form-data") ? "multipart/form-data" : "application/x-www-form-urlencoded";
      const required = form.filter((param) => param.required).map((param) => param.name);
      requestBody = { required: required.length > 0, content: { [type]: { schema: { type: "object", properties, required }, encoding } } };
    }

    const responses: Dict = {};
    for (const [status, raw] of Object.entries<any>(op.responses ?? {})) {
      const response = deref({ components: { responses: doc.responses ?? {} } }, raw) ?? {};
      const type = produces.find((item) => /json/.test(item)) ?? produces[0] ?? "application/json";
      const example = response.examples?.[type] ?? response.examples?.["application/json"];
      responses[status] = {
        description: response.description,
        ...(response.schema ? { content: { [type]: { schema: response.schema, ...(example === undefined ? {} : { example }) } } } : {}),
      };
    }
    return {
      ...op,
      parameters: params.filter((param) => param.in !== "body" && param.in !== "formData").map(upgradeParam),
      requestBody,
      responses,
    };
  };

  const paths: Dict = {};
  for (const [route, item] of Object.entries<any>(doc.paths ?? {})) {
    if (!isObject(item)) continue;
    paths[route] = {};
    for (const method of METHODS) {
      if (isObject(item[method])) paths[route][method] = upgradeOperation(item[method], item.parameters ?? []);
    }
  }

  const securitySchemes: Dict = {};
  for (const [id, scheme] of Object.entries<any>(doc.securityDefinitions ?? {})) {
    securitySchemes[id] = scheme?.type === "basic" ? { type: "http", scheme: "basic" } : scheme;
  }
  const scheme = doc.schemes?.includes("https") || !doc.schemes?.length ? "https" : doc.schemes[0];
  const url = doc.host ? `${scheme}://${doc.host}${doc.basePath ?? ""}` : (doc.basePath ?? "/");
  return {
    openapi: "3.0.3",
    info: doc.info ?? {},
    servers: [{ url }],
    paths,
    security: doc.security,
    components: { schemas: doc.definitions ?? {}, securitySchemes },
    ...(doc["x-external"] ? { "x-external": doc["x-external"] } : {}),
  };
}

/** Auth schemes → environment variables. `free` ones only ask for a User-Agent, which we always send. */
export function readAuth(schemes: Dict, slug: string): { auth: Record<string, AuthScheme>; free: Set<string> } {
  const prefix = slug.toUpperCase();
  const auth: Record<string, AuthScheme> = {};
  const free = new Set<string>();
  const owner = new Map<string, string>();
  const claim = (id: string, kind: string, names: string[]): string[] => {
    // Bearer-style schemes can share one token; anything else that collides gets a name of its own.
    const clash = names.some((name) => owner.has(name) && owner.get(name) !== kind);
    const final = clash ? names.map((name) => name.replace(prefix, `${prefix}_${snake(id).toUpperCase()}`)) : names;
    final.forEach((name) => owner.set(name, kind));
    return final;
  };
  for (const [id, scheme] of Object.entries<any>(schemes)) {
    const type = String(scheme?.type ?? "").toLowerCase();
    if (type === "http" && String(scheme.scheme).toLowerCase() === "basic") {
      auth[id] = { kind: "basic", env: claim(id, "basic", [`${prefix}_USERNAME`, `${prefix}_PASSWORD`]) };
    } else if (type === "http" || type === "oauth2" || type === "openidconnect") {
      auth[id] = { kind: "bearer", env: claim(id, "bearer", [`${prefix}_TOKEN`]) };
    } else if (type === "apikey" && typeof scheme.name === "string") {
      if (scheme.name.toLowerCase() === "user-agent") {
        free.add(id);
        continue;
      }
      const kind = scheme.in === "query" ? "query" : scheme.in === "cookie" ? "cookie" : "header";
      auth[id] = { kind, name: scheme.name, env: claim(id, `${kind}:${scheme.name}`, [`${prefix}_API_KEY`]) };
    }
  }
  return { auth, free };
}

/** Prefer JSON, then forms, then whatever is offered. */
function pickContent(content: unknown): [string, Dict] | undefined {
  if (!isObject(content)) return undefined;
  const entries = Object.entries<any>(content).filter(([, media]) => isObject(media));
  const rank = (type: string) =>
    /^application\/json/.test(type) ? 0 : /[+/]json/.test(type) ? 1 : /x-www-form-urlencoded/.test(type) ? 2 : /multipart/.test(type) ? 3 : 4;
  return entries.sort(([a], [b]) => rank(a) - rank(b))[0];
}

function readParam(doc: Dict, raw: any): Param | undefined {
  const param = deref(doc, raw);
  if (!isObject(param) || typeof param.name !== "string" || !["path", "query", "header", "cookie"].includes(param.in)) return undefined;
  // OpenAPI says these three are described elsewhere (content negotiation and security).
  if (param.in === "header" && /^(accept|content-type|authorization|user-agent)$/i.test(param.name)) return undefined;
  const media = pickContent(param.content);
  const example = param.example ?? Object.values<any>(param.examples ?? {})[0]?.value;
  const schema: Dict = { ...(param.schema ?? media?.[1].schema ?? { type: "string" }) };
  if (example !== undefined && schema.example === undefined && !schema.$ref) schema.example = example;
  return {
    name: param.name,
    in: param.in,
    required: param.in === "path" || param.required === true,
    description: plain(param.description ?? ""),
    schema,
    style: param.style,
    explode: param.explode,
    multiSegment: param["x-multi-segment"] === true || param.allowReserved === true || undefined,
  };
}

function readOperation(doc: Dict, route: string, method: string, item: Dict, op: Dict, auth: Dict, free: Set<string>): Operation {
  const params = new Map<string, Param>();
  for (const raw of [...(Array.isArray(item.parameters) ? item.parameters : []), ...(Array.isArray(op.parameters) ? op.parameters : [])]) {
    const param = readParam(doc, raw);
    if (param) params.set(`${param.in}:${param.name}`, param);
  }
  // Every `{placeholder}` must be fillable, declared or not; a declared param without a placeholder is noise.
  const placeholders = [...route.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]!);
  for (const name of placeholders) {
    if (!params.has(`path:${name}`)) {
      params.set(`path:${name}`, { name, in: "path", required: true, description: "", schema: { type: "string" } });
    }
  }
  for (const [key, param] of params) if (param.in === "path" && !placeholders.includes(param.name)) params.delete(key);

  // Stripe and others declare empty bodies on GETs, which HTTP clients refuse to send.
  const requestBody = method === "get" || method === "head" ? undefined : deref(doc, op.requestBody);
  const content = pickContent(requestBody?.content);
  let body: Body | undefined;
  if (content) {
    const [contentType, media] = content;
    const schema = { ...(media.schema ?? {}) };
    const example = media.example ?? deref(doc, Object.values<any>(media.examples ?? {})[0])?.value;
    if (example !== undefined && !schema.$ref) schema.example = example;
    body = {
      contentType,
      required: requestBody.required === true,
      description: plain(requestBody.description ?? ""),
      schema,
      encoding: media.encoding ?? {},
    };
  }

  const responses = Object.entries<any>(op.responses ?? {});
  const success = responses.find(([code]) => /^2\d\d$/.test(code)) ?? responses.find(([code]) => /^2xx$/i.test(code) || code === "default");
  let response: Operation["response"];
  if (success) {
    const status = Number(success[0]) || 200;
    const media = pickContent(deref(doc, success[1])?.content);
    if (media) {
      const example = media[1].example ?? deref(doc, Object.values<any>(media[1].examples ?? {})[0])?.value;
      response = { status, contentType: media[0].includes("*") ? "application/json" : media[0], schema: media[1].schema, example };
    } else response = { status, contentType: "" };
  }

  const requirements: any[] = Array.isArray(op.security) ? op.security : Array.isArray(doc.security) ? doc.security : [];
  const alternatives = requirements.filter(isObject).map((requirement) => Object.keys(requirement).filter((id) => !free.has(id)));
  const security = alternatives.map((ids) => ids.filter((id) => auth[id])).filter((ids) => ids.length > 0);
  // Last, so credentials are still used when there are some.
  if (security.length && alternatives.some((ids) => !ids.length)) security.push([]);

  const firstSegment = route.split("/").find((part) => part && !part.startsWith("{") && !/^(api|v\d+)$/i.test(part));
  const summary = plain(op.summary ?? "");
  const description = plain(op.description ?? item.description ?? "");
  return {
    key: `${method.toUpperCase()} ${route}`,
    operationId: typeof op.operationId === "string" ? op.operationId : undefined,
    method: method.toUpperCase(),
    path: route,
    tag: String(op.tags?.[0] ?? firstSegment ?? "default"),
    summary: summary || clip(description.split("\n")[0] ?? "", 120),
    description,
    deprecated: op.deprecated === true,
    params: [...params.values()],
    body,
    response,
    security,
    headers: {},
  };
}

function readBaseUrl(doc: Dict, source: string): string {
  const server = (Array.isArray(doc.servers) ? doc.servers : []).find((item: any) => typeof item?.url === "string");
  let url: string = server?.url ?? "";
  for (const [name, variable] of Object.entries<any>(server?.variables ?? {})) {
    url = url.replaceAll(`{${name}}`, String(variable?.default ?? ""));
  }
  if (isUrl(source)) url = new URL(url || "/", source).href;
  return isUrl(url) ? url.replace(/\/+$/, "") : "";
}

export interface LoadOptions {
  slug?: string;
  warn: (message: string) => void;
}

export async function loadOpenApi(input: Dict, source: string, { slug, warn }: LoadOptions): Promise<Api> {
  const location = isUrl(source) ? source : path.resolve(source);
  await bundleExternalRefs(input, location, warn);
  const doc = String(input.swagger ?? "").startsWith("2") ? upgradeSwagger2(input) : input;
  const title = plain(doc.info?.title ?? "") || "API";
  const { auth, free } = readAuth(deref(doc, doc.components?.securitySchemes) ?? {}, slug ?? slugify(title));

  const operations: Operation[] = [];
  for (const [route, rawItem] of Object.entries<any>(doc.paths ?? {})) {
    const item = deref(doc, rawItem);
    if (!isObject(item)) continue;
    for (const method of METHODS) {
      if (isObject(item[method])) operations.push(readOperation(doc, route, method, item, item[method], auth, free));
    }
  }
  if (!operations.length) throw new UserError("The spec parsed, but it has no operations under `paths`.");
  return {
    title,
    version: String(doc.info?.version ?? "1.0.0"),
    description: clip(plain(doc.info?.description ?? ""), 1500),
    baseUrl: readBaseUrl(doc, source),
    source,
    auth,
    operations,
    doc,
  };
}
