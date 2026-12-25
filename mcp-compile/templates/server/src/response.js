/** Turns an HTTP response into something worth putting in a model's context. */

/** About 6k tokens. Raise it with MAX_RESPONSE_CHARS if your client can afford more. */
export const CHARACTER_LIMIT = Number(process.env.MAX_RESPONSE_CHARS) || 25_000;
const MAX_BYTES = 10 * 1024 * 1024;

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const message = (text) => ({ content: [{ type: "text", text }] });

async function readBody(response) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`The response is larger than ${MAX_BYTES / 1024 / 1024} MB. Narrow the request with filters or a smaller page.`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** The bytes as text, or undefined when they aren't valid UTF-8 text. */
function decodeText(bytes) {
  if (bytes.includes(0)) return undefined;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** Nulls and API hyperlinks (`comments_url`, `_links`) are the bulk of many responses and rarely help. */
function dropNoise(value) {
  if (Array.isArray(value)) return value.map(dropNoise);
  if (!isObject(value)) return value;
  const kept = Object.entries(value).filter(([key, item]) => {
    if (item === null) return false;
    return !(key === "_links" || (/_url$/.test(key) && key !== "html_url" && typeof item === "string"));
  });
  return Object.fromEntries(kept.map(([key, item]) => [key, dropNoise(item)]));
}

/** The array or string holding the most text, as { parent, key, depth }. */
function largestPart(root) {
  let best;
  const visit = (parent, key, depth) => {
    const value = parent[key];
    if ((Array.isArray(value) && value.length > 1) || (typeof value === "string" && value.length > 400)) {
      // Prefer outer lists: dropping whole items beats gutting each one.
      const weight = JSON.stringify(value).length / (depth + 1);
      if (!best || weight > best.weight) best = { parent, key, depth, weight };
    }
    if (typeof value === "object" && value !== null) for (const child of Object.keys(value)) visit(value, child, depth + 1);
  };
  visit(root, "value", 0);
  return best;
}

/**
 * Fit data in the limit by returning fewer items, never by cutting JSON mid-way.
 * Returns the text and notes telling the model what was left out.
 */
export function fit(data, limit = CHARACTER_LIMIT) {
  const whole = JSON.stringify(data);
  if (whole.length <= limit) return { text: whole, notes: [] };
  const root = { value: dropNoise(structuredClone(data)) };
  const totals = new Map(); // label → original length, for lists near the top where a count is meaningful
  const notes = new Set(["null fields and API links removed"]);
  let text;
  while ((text = JSON.stringify(root.value)).length > limit) {
    const part = largestPart(root);
    if (!part) return { text: text.slice(0, limit), notes: [...notes, "text cut off"] };
    const { parent, key, depth } = part;
    const value = parent[key];
    if (typeof value === "string") {
      parent[key] = `${value.slice(0, Math.max(200, Math.floor(value.length / 2)))}…`;
      notes.add("long text shortened");
    } else {
      parent[key] = value.slice(0, Math.ceil(value.length / 2));
      if (depth > 1) notes.add(`some "${key}" lists shortened`);
      else if (!totals.has(key)) totals.set(key, { total: value.length, count: () => parent[key].length, label: depth === 0 ? "items" : `"${key}"` });
    }
  }
  for (const { total, count, label } of totals.values()) notes.add(`showing the first ${count()} of ${total} ${label}`);
  return { text, notes: [...notes] };
}

/** `Link: <…?page=2>; rel="next"` → the arguments that fetch the next page. */
function nextPage(response, tool, sentUrl) {
  const link = /<([^>]+)>\s*;[^,]*rel="?next"?/i.exec(response.headers.get("link") ?? "")?.[1];
  if (!link) return undefined;
  const next = new URL(link, sentUrl).searchParams;
  const changed = tool.request.params
    .filter((param) => param.in === "query" && next.has(param.name) && next.get(param.name) !== sentUrl.searchParams.get(param.name))
    .map((param) => `${param.arg}=${JSON.stringify(next.get(param.name))}`);
  return changed.length ? `More results: call again with ${changed.join(", ")}.` : undefined;
}

function paginationHint(tool) {
  const args = tool.request.params.map((param) => param.arg).filter((arg) => /page|limit|offset|cursor|per_|size|count|fields|since|filter|q$|query/i.test(arg));
  return args.length ? ` To see the rest, narrow the request with ${args.slice(0, 5).join(", ")}.` : "";
}

export async function toResult(response, tool, sentUrl) {
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const bytes = await readBody(response);
  if (!bytes.length) return message(`Success: HTTP ${response.status} with no content.`);
  if (/^image\/(png|jpeg|gif|webp)$/.test(type)) return { content: [{ type: "image", data: bytes.toString("base64"), mimeType: type }] };

  // Judge by content, not type: plenty of text is served as application/something-custom.
  const text = decodeText(bytes);
  if (text === undefined) return message(`Received ${bytes.length} bytes of ${type || "binary data"}, which can't be shown as text.`);
  let data;
  if (/json/.test(type) || /^\s*[[{]/.test(text)) {
    try {
      data = JSON.parse(text);
    } catch {}
  }
  if (data === undefined) {
    const cut = text.length > CHARACTER_LIMIT;
    return message(cut ? `${text.slice(0, CHARACTER_LIMIT)}\n\n[Cut off at ${CHARACTER_LIMIT} of ${text.length} characters.${paginationHint(tool)}]` : text);
  }
  const { text: json, notes } = fit(data);
  const extra = [];
  if (notes.length) extra.push(`[Shortened to fit: ${notes.join("; ")}.${paginationHint(tool)}]`);
  // After shortening, the next page would skip the items that were just dropped.
  else extra.push(nextPage(response, tool, sentUrl));
  return message([json, ...extra.filter(Boolean)].join("\n\n"));
}

/** An error the model can act on: what happened, what the API said, and what to try. */
export async function toError(response, tool, { missingEnv, authHeaders }) {
  const { status } = response;
  const detail = (await readBody(response).catch(() => Buffer.alloc(0))).toString("utf8").replace(/<(style|script)[\s\S]*?<\/\1>|<[^>]+>/gi, " ").replace(/\s+/g, " ").trim().slice(0, 1500);
  const setup = missingEnv.length ? `No credentials are configured. Ask the user to set ${missingEnv.join(" or ")} in this server's .env file and restart it.` : undefined;
  const hints = {
    400: "Check the arguments against the message above and this tool's schema.",
    401: setup ?? "The configured credentials were rejected. Ask the user to check them; retrying won't help.",
    403: setup ?? (authHeaders.length ? "The configured credentials don't allow this, or the API is rate limiting. Don't retry unchanged." : "The API refused access."),
    404: `Nothing exists at that address. Check the identifiers, using a list or search tool to find valid ones.${setup ? ` It may also be private: ${setup}` : ""}`,
    409: "The resource's current state conflicts with this change. Fetch it, then try again.",
    422: "Check the arguments against the message above and this tool's schema.",
    429: `Rate limited.${response.headers.get("retry-after") ? ` Retry after ${response.headers.get("retry-after")} (seconds or date).` : " Wait before retrying."}`,
  };
  const hint = hints[status] ?? (status >= 500 ? "The API itself failed. Try again later." : "");
  return {
    isError: true,
    content: [{ type: "text", text: [`HTTP ${status} from ${tool.request.method} ${tool.request.path}`, detail, hint].filter(Boolean).join("\n") }],
  };
}
