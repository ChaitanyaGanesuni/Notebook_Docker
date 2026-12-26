/**
 * Turns a tool call into an HTTP request. Each file in `tools/` says where every argument goes;
 * nothing here is specific to one API.
 */

/** The arguments can't be sent safely. The message goes back to the model. */
export class InputError extends Error {}

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value) => (typeof value === "object" ? JSON.stringify(value) : String(value));

/** Commas, colons and @ are legal in paths and queries, and some APIs reject them percent-encoded. */
const encode = (value) => encodeURIComponent(value).replace(/%2C/g, ",").replace(/%3A/g, ":").replace(/%40/g, "@");

function encodePath(value, { arg, multiSegment }) {
  const raw = Array.isArray(value) ? value.map(text).join(",") : text(value);
  const segments = multiSegment ? raw.split("/") : [raw];
  // "../admin" would survive encoding as a dot segment and silently hit a different endpoint.
  if (raw === "" || segments.some((segment) => segment === "." || segment === "..")) {
    throw new InputError(`"${arg}" can't be empty or contain "." or ".." path segments.`);
  }
  return segments.map(encode).join("/");
}

/** a[b][0]=c */
function bracketPairs(key, value) {
  if (Array.isArray(value)) return value.flatMap((item, index) => bracketPairs(`${key}[${index}]`, item));
  if (isObject(value)) return Object.entries(value).flatMap(([name, item]) => bracketPairs(`${key}[${name}]`, item));
  return [[key, text(value)]];
}

/** OpenAPI query styles: https://spec.openapis.org/oas/v3.1.1.html#style-values */
function queryPairs(name, value, { style = "form", explode = style === "form" }) {
  if (!Array.isArray(value) && !isObject(value)) return [[name, text(value)]];
  if (style === "deepObject") return bracketPairs(name, value);
  if (isObject(value)) {
    return explode ? Object.entries(value).map(([key, item]) => [key, text(item)]) : [[name, Object.entries(value).flat().map(text).join(",")]];
  }
  if (explode) return value.map((item) => [name, text(item)]);
  const separator = { spaceDelimited: " ", pipeDelimited: "|" }[style] ?? ",";
  return [[name, value.map(text).join(separator)]];
}

const encodePairs = (pairs) => pairs.map(([key, value]) => `${encode(key)}=${encode(value)}`).join("&");

function buildBody(body, args) {
  let value;
  if (body.arg) value = args[body.arg];
  else {
    const present = Object.entries(body.fields).filter(([arg]) => args[arg] !== undefined);
    if (present.length || body.required) value = Object.fromEntries(present.map(([arg, field]) => [field, args[arg]]));
  }
  if (value === undefined) return undefined;

  switch (body.type) {
    case "json":
      return { contentType: body.contentType, data: JSON.stringify(value) };
    case "form": {
      const nested = (item) => isObject(item) || (Array.isArray(item) && item.some((entry) => typeof entry === "object"));
      const pairs = Object.entries(value).flatMap(([field, item]) =>
        body.deepFields?.includes(field) || nested(item) ? bracketPairs(field, item) : queryPairs(field, item, {}),
      );
      return { contentType: body.contentType, data: new URLSearchParams(pairs).toString() };
    }
    case "multipart": {
      const form = new FormData();
      for (const [field, item] of Object.entries(value)) {
        for (const entry of Array.isArray(item) ? item : [item]) {
          if (body.fileFields?.includes(field)) form.append(field, new Blob([Buffer.from(entry, "base64")]), field);
          else form.append(field, text(entry));
        }
      }
      return { data: form }; // fetch adds the content type with its boundary
    }
    case "binary":
      return { contentType: body.contentType, data: Buffer.from(value, "base64") };
    default:
      return { contentType: body.contentType, data: text(value) };
  }
}

/** The credential for an auth scheme, or undefined when its environment variable isn't set. */
function credential(scheme, env) {
  const [first, second] = scheme.env.map((name) => env[name]?.trim());
  if (!first) return undefined;
  switch (scheme.kind) {
    case "bearer":
      return { header: ["authorization", /^(bearer|token|basic) /i.test(first) ? first : `Bearer ${first}`] };
    case "basic":
      return { header: ["authorization", `Basic ${Buffer.from(`${first}:${second ?? ""}`).toString("base64")}`] };
    case "query":
      return { query: [scheme.name, first] };
    case "cookie":
      return { cookie: `${scheme.name}=${first}` };
    default:
      return { header: [scheme.name, first] };
  }
}

/**
 * @returns {{ url: URL, method: string, headers: Headers, body: any, authHeaders: string[], missingEnv: string[] }}
 * `missingEnv` lists the variables that would authenticate this call when none is configured.
 */
export function buildRequest(tool, args, api, env) {
  const { request } = tool;
  const baseUrl = (env[api.baseUrlEnv] || api.baseUrl || "").replace(/\/+$/, "");
  if (!baseUrl) throw new InputError(`This server doesn't know the API's address. Set ${api.baseUrlEnv} and restart it.`);

  let path = request.path;
  const query = [];
  const headers = new Headers({ accept: request.accept, "user-agent": api.userAgent, ...request.headers });
  const cookies = [];
  for (const param of request.params) {
    const value = args[param.arg];
    if (value === undefined) continue;
    if (param.in === "path") {
      const encoded = encodePath(value, param);
      path = path.replace(`{${param.name}}`, () => encoded);
    } else if (param.in === "query") query.push(...queryPairs(param.name, value, param));
    else if (param.in === "header") headers.set(param.name, Array.isArray(value) ? value.map(text).join(",") : text(value));
    else cookies.push(`${param.name}=${encodeURIComponent(text(value))}`);
  }

  const authHeaders = [];
  const options = request.security.map((ids) => ids.map((id) => api.auth[id]));
  const ready = options.find((schemes) => schemes.every((scheme) => credential(scheme, env)));
  for (const scheme of ready ?? []) {
    const found = credential(scheme, env);
    if (found.header) {
      headers.set(...found.header);
      authHeaders.push(found.header[0]);
    }
    if (found.query) query.push(found.query);
    if (found.cookie) cookies.push(found.cookie);
  }
  if (cookies.length) {
    headers.set("cookie", cookies.join("; "));
    authHeaders.push("cookie");
  }

  const body = request.body ? buildBody(request.body, args) : undefined;
  if (body?.contentType) headers.set("content-type", body.contentType);
  const queryString = encodePairs(query);
  const url = new URL(baseUrl + path + (queryString ? (path.includes("?") ? "&" : "?") + queryString : ""));
  return {
    url,
    method: request.method,
    headers,
    body: body?.data,
    authHeaders,
    missingEnv: ready?.length ? [] : [...new Set(options.flat().map((scheme) => scheme.env[0]))],
  };
}
