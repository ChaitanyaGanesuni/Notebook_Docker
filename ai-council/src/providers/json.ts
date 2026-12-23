import type { z } from "zod";
import type { JsonSchema } from "@/orchestration/schemas";

/** Pulls the outermost JSON object out of a model reply that may wrap it in prose or fences. */
export function extractJson(raw: string): unknown {
  const withoutThinking = raw.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, "").trim();
  try {
    return JSON.parse(withoutThinking);
  } catch {
    // Fall through to scanning.
  }
  for (let start = withoutThinking.indexOf("{"); start !== -1; start = withoutThinking.indexOf("{", start + 1)) {
    const end = matchingBrace(withoutThinking, start);
    if (end === -1) continue;
    try {
      return JSON.parse(withoutThinking.slice(start, end + 1));
    } catch {
      // Try the next opening brace.
    }
  }
  throw new SyntaxError("The reply did not contain a complete JSON object.");
}

function matchingBrace(source: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  return -1;
}

/**
 * Repairs harmless type slips from weaker models before strict validation:
 * numbers sent as strings, one string where a list was asked for, enum casing,
 * confidence on a 0-100 scale, over-long lists. It never invents content:
 * a missing list becomes empty, but a missing required value still fails.
 */
export function coerceToSchema(schema: JsonSchema, value: unknown, key = ""): unknown {
  const variants = (schema.anyOf ?? schema.oneOf) as JsonSchema[] | undefined;
  if (variants) {
    const nullable = variants.some((v) => v.type === "null");
    if (nullable && (value === null || value === undefined || value === "" || value === "null")) return null;
    const main = variants.find((v) => v.type !== "null");
    return main ? coerceToSchema(main, value, key) : value;
  }

  if (Array.isArray(schema.type)) {
    // The short form of the same thing: { "type": ["string", "null"] }.
    return coerceToSchema({ anyOf: schema.type.map((type) => ({ ...schema, type })) }, value, key);
  }

  const options = schema.enum as unknown[] | undefined;
  if (options && typeof value === "string") {
    if (options.includes(value)) return value;
    const norm = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "");
    return options.find((o) => typeof o === "string" && norm(o) === norm(value)) ?? value;
  }

  switch (schema.type) {
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
      const props = (schema.properties ?? {}) as Record<string, JsonSchema>;
      const input = value as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [name, sub] of Object.entries(props)) {
        const v = coerceToSchema(sub, input[name], name);
        if (v !== undefined) out[name] = v;
      }
      return out;
    }
    case "array": {
      const items = (schema.items ?? {}) as JsonSchema;
      let list: unknown[];
      if (value === undefined || value === null || value === "") list = [];
      else if (Array.isArray(value)) list = value;
      else list = [value];
      const coerced = list
        .map((item) => coerceToSchema(items, item, key))
        .filter((item) => item !== null && item !== undefined && item !== "");
      const max = schema.maxItems as number | undefined;
      return max === undefined ? coerced : coerced.slice(0, max);
    }
    case "number":
    case "integer": {
      let n = typeof value === "string" ? Number(value.replace(/%$/, "").trim()) : value;
      if (typeof n !== "number" || !Number.isFinite(n)) return value;
      if (key === "confidence" && n > 1 && n <= 100) n = n / 100;
      const min = schema.minimum as number | undefined;
      const max = schema.maximum as number | undefined;
      let num = n as number;
      if (min !== undefined && num < min) num = min;
      if (max !== undefined && num > max) num = max;
      return schema.type === "integer" ? Math.round(num) : num;
    }
    case "string": {
      if (typeof value === "number" || typeof value === "boolean") return String(value);
      if (typeof value !== "string") {
        // Some models wrap list entries as { "text": "..." }. Unwrap a single string value.
        if (value && typeof value === "object" && !Array.isArray(value)) {
          const strings = Object.values(value).filter((v): v is string => typeof v === "string");
          if (strings.length === 1) return strings[0];
        }
        return value;
      }
      const max = schema.maxLength as number | undefined;
      return max !== undefined && value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
    }
    case "boolean":
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    default:
      return value;
  }
}

export type ParseOutcome<T> = { ok: true; data: T } | { ok: false; issues: string[] };

export function parseStructured<T>(raw: string, schema: z.ZodType<T>, json: JsonSchema): ParseOutcome<T> {
  let value: unknown;
  try {
    value = extractJson(raw);
  } catch (error) {
    return { ok: false, issues: [(error as Error).message] };
  }
  const result = schema.safeParse(coerceToSchema(json, value));
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    issues: result.error.issues
      .slice(0, 12)
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
  };
}

/**
 * Reads one top-level string field out of a JSON document while it is still
 * streaming, so the room can show an agent's words as the model writes them.
 */
export class JsonFieldStream {
  private buffer = "";
  private cursor = -1;
  private finished = false;

  constructor(private readonly field: string) {}

  /** Returns the newly available decoded characters of the field. */
  push(delta: string): string {
    if (this.finished) return "";
    this.buffer += delta;
    if (this.cursor === -1) {
      const match = new RegExp(`"${this.field}"\\s*:\\s*"`).exec(this.buffer);
      if (!match) return "";
      this.cursor = match.index + match[0].length;
    }
    let out = "";
    while (this.cursor < this.buffer.length) {
      const c = this.buffer[this.cursor];
      if (c === '"') {
        this.finished = true;
        break;
      }
      if (c !== "\\") {
        out += c;
        this.cursor++;
        continue;
      }
      const next = this.buffer[this.cursor + 1];
      if (next === undefined) break;
      if (next === "u") {
        const hex = this.buffer.slice(this.cursor + 2, this.cursor + 6);
        if (hex.length < 4) break;
        const code = Number.parseInt(hex, 16);
        // Hold a high surrogate until its pair has arrived.
        if (code >= 0xd800 && code <= 0xdbff) {
          const pair = this.buffer.slice(this.cursor + 6, this.cursor + 12);
          if (pair.length < 6) break;
          out += String.fromCharCode(code, Number.parseInt(pair.slice(2), 16));
          this.cursor += 12;
          continue;
        }
        out += String.fromCharCode(code);
        this.cursor += 6;
        continue;
      }
      out += ({ n: "\n", t: "\t", r: "", b: "", f: "" } as Record<string, string>)[next] ?? next;
      this.cursor += 2;
    }
    return out;
  }
}
