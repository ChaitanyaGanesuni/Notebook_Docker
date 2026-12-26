import { resolveRef } from "./load/openapi.ts";
import { clip, plain } from "./text.ts";
import type { Dict } from "./types.ts";

/** Formats the MCP SDK's validator enforces. Vendor formats (int64, decimal, …) are dropped. */
const FORMATS = new Set(["date", "date-time", "time", "email", "uri", "uuid", "ipv4", "ipv6", "hostname"]);
const COPIED = [
  "enum", "const", "default", "minimum", "maximum", "multipleOf", "minLength", "maxLength",
  "minItems", "maxItems", "uniqueItems", "minProperties", "maxProperties",
];
const isObject = (value: unknown): value is Dict => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A fractional `multipleOf` can't be enforced: in floating point 39.7392 is not a multiple of 0.0001, so
 * validators reject good input. Tell the model instead.
 */
export const stepNote = (step: unknown): string => (typeof step === "number" && !Number.isInteger(step) ? `Multiple of ${step}.` : "");

class TooLarge extends Error {}

interface Context {
  doc: Dict;
  direction: "request" | "response";
  maxDepth: number;
  nodes: number;
  maxNodes: number;
  /** Set when recursion or the depth limit replaced a nested schema with "any object". */
  loosened: boolean;
}

/**
 * Convert an OpenAPI 3.0/3.1 schema to plain JSON Schema with every `$ref` inlined, because MCP clients
 * disagree on whether they follow refs. Recursive and very deep parts become "any object", which only ever
 * accepts more than the API does.
 */
function convert(node: any, context: Context, depth: number, stack: string[]): Dict {
  if (++context.nodes > context.maxNodes) throw new TooLarge();
  if (!isObject(node)) return {};
  if (typeof node.$ref === "string") {
    const { $ref, ...siblings } = node;
    const target = resolveRef(context.doc, $ref);
    if (stack.includes($ref) || depth > context.maxDepth || target === undefined) return loosen(target, siblings, context);
    const resolved = convert(target, context, depth, [...stack, $ref]);
    const description = plain(siblings.description);
    return description ? { ...resolved, description } : resolved;
  }
  if (depth > context.maxDepth && (node.properties || node.items || node.allOf || node.oneOf || node.anyOf)) return loosen(node, {}, context);

  let out: Dict = {};
  if (Array.isArray(node.allOf)) {
    out = node.allOf.map((part: any) => convert(part, context, depth, stack)).reduce(merge, {} as Dict);
  }
  for (const key of ["oneOf", "anyOf"] as const) {
    if (!Array.isArray(node[key]) || !node[key].length) continue;
    const variants = node[key].map((part: any) => convert(part, context, depth + 1, stack));
    if (variants.length === 1) out = merge(out, variants[0]!);
    // `oneOf` rejects a value matching two variants, and real specs overlap constantly.
    else out.anyOf = variants;
  }

  const own: Dict = {};
  for (const key of COPIED) if (node[key] !== undefined) own[key] = node[key];
  const step = stepNote(own.multipleOf);
  if (step) delete own.multipleOf;
  const types = [node.type].flat().filter((type) => typeof type === "string" && type !== "file");
  if (!types.length && isObject(node.properties)) types.push("object");
  if (!types.length && node.items) types.push("array");
  if (node.type === "file") types.push("string");
  if (types.length) own.type = types.length === 1 ? types[0] : types;

  // OpenAPI 3.0 writes exclusive bounds as booleans beside minimum/maximum.
  for (const [exclusive, bound] of [["exclusiveMinimum", "minimum"], ["exclusiveMaximum", "maximum"]] as const) {
    if (typeof node[exclusive] === "number") own[exclusive] = node[exclusive];
    else if (node[exclusive] === true && typeof own[bound] === "number") {
      own[exclusive] = own[bound];
      delete own[bound];
    }
  }
  if (FORMATS.has(node.format)) own.format = node.format;
  if (typeof node.pattern === "string" && isRegExp(node.pattern)) own.pattern = node.pattern;
  if (Array.isArray(own.enum) && !own.enum.length) delete own.enum;

  if (isObject(node.properties)) {
    const hidden = context.direction === "request" ? "readOnly" : "writeOnly";
    own.properties = {};
    for (const [name, child] of Object.entries(node.properties)) {
      const target = isObject(child) && typeof child.$ref === "string" ? resolveRef(context.doc, child.$ref) : child;
      if ((child as Dict)?.[hidden] === true || target?.[hidden] === true) continue;
      own.properties[name] = convert(child, context, depth + 1, stack);
    }
  }
  if (Array.isArray(node.required)) {
    const known = own.properties;
    own.required = node.required.filter((name: unknown) => typeof name === "string" && (!known || !(node.properties[name]) || name in known));
    if (!own.required.length) delete own.required;
  }
  if (node.items !== undefined) own.items = convert(node.items, context, depth + 1, stack);
  if (isObject(node.additionalProperties)) own.additionalProperties = convert(node.additionalProperties, context, depth + 1, stack);
  else if (typeof node.additionalProperties === "boolean") own.additionalProperties = node.additionalProperties;

  const description = [plain(node.description) || plain(node.title), step].filter(Boolean).join(" ");
  if (description) own.description = description;
  const example = node.example ?? (Array.isArray(node.examples) ? node.examples[0] : undefined);
  if (example !== undefined) own.examples = [example];

  out = merge(out, own);
  if (node.nullable === true) allowNull(out);
  else if (out.default === null && !allowsNull(out)) delete out.default;
  return out;
}

function loosen(target: any, siblings: Dict, context: Context): Dict {
  context.loosened = true;
  const description = plain(siblings.description) || plain(target?.description);
  const type = target?.type === "array" ? "array" : target?.properties || target?.type === "object" ? "object" : undefined;
  return { ...(type ? { type } : {}), ...(description ? { description } : {}) };
}

function merge(a: Dict, b: Dict): Dict {
  const out: Dict = { ...a, ...b };
  if (a.properties && b.properties) {
    out.properties = { ...a.properties };
    for (const [name, schema] of Object.entries<Dict>(b.properties)) {
      out.properties[name] = name in a.properties ? merge(a.properties[name], schema) : schema;
    }
  }
  if (a.required && b.required) out.required = [...new Set([...a.required, ...b.required])];
  // allOf + additionalProperties:false on one part would reject the other part's fields.
  if (a.properties && b.properties && (a.additionalProperties === false || b.additionalProperties === false)) delete out.additionalProperties;
  if (a.anyOf && b.anyOf) out.anyOf = a.anyOf;
  return out;
}

const allowsNull = (schema: Dict) => [schema.type].flat().includes("null") || schema.enum?.includes(null) || schema.type === undefined;

function allowNull(schema: Dict): void {
  if (schema.type) schema.type = [...new Set([schema.type].flat().concat("null"))];
  if (Array.isArray(schema.enum) && !schema.enum.includes(null)) schema.enum = [...schema.enum, null];
  if (schema.anyOf) schema.anyOf = [...schema.anyOf, { type: "null" }];
}

/** The SDK compiles patterns with the `u` flag, which rejects escapes that many specs use. */
function isRegExp(pattern: string): boolean {
  try {
    new RegExp(pattern, "u");
    return true;
  } catch {
    return false;
  }
}

export interface Converted {
  schema: Dict;
  loosened: boolean;
}

/** Convert a request schema, reducing depth until it fits a size an LLM can afford to read. */
export function requestSchema(doc: Dict, node: Dict, maxChars = 8_000): Converted {
  for (let maxDepth = 7; ; maxDepth--) {
    const context: Context = { doc, direction: "request", maxDepth, nodes: 0, maxNodes: 4000, loosened: false };
    try {
      const schema = convert(node, context, 0, []);
      if (maxDepth === 1 || JSON.stringify(slim(schema)).length <= maxChars) return { schema, loosened: context.loosened };
    } catch (error) {
      if (!(error instanceof TooLarge)) throw error;
      if (maxDepth === 1) return { schema: { type: "object", description: "Request body; see the API docs." }, loosened: true };
    }
  }
}

/** Response schemas are only used for a sample and a field list, so convert just the top. */
export function responseSchema(doc: Dict, node: Dict): Dict {
  for (let maxDepth = 3; maxDepth > 0; maxDepth--) {
    try {
      return convert(node, { doc, direction: "response", maxDepth, nodes: 0, maxNodes: 3000, loosened: false }, 0, []);
    } catch (error) {
      if (!(error instanceof TooLarge)) throw error;
    }
  }
  return {};
}

/** Drop what costs context without helping a model: long prose, and examples bigger than a phrase. */
export function slim(schema: Dict, descriptionLimit = 300): Dict {
  const out: Dict = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === "properties") out.properties = Object.fromEntries(Object.entries<Dict>(value).map(([name, child]) => [name, slim(child, 160)]));
    else if (key === "items" || (key === "additionalProperties" && isObject(value))) out[key] = slim(value, 160);
    else if (key === "anyOf") out.anyOf = value.map((variant: Dict) => slim(variant, 160));
    else if (key === "description") out.description = clip(value, descriptionLimit);
    else if (key === "examples") {
      if (["string", "number"].includes(typeof value[0]) && String(value[0]).length <= 60 && !schema.enum) out.examples = value;
    } else out[key] = value;
  }
  return out;
}

const STRING_SAMPLES: Dict = {
  date: "2025-01-15", "date-time": "2025-01-15T09:30:00Z", time: "09:30:00Z", email: "ada@example.com",
  uri: "https://example.com/item", uuid: "3fa85f64-5717-4562-b3fc-2c963f66afa6", ipv4: "192.0.2.1", ipv6: "2001:db8::1", hostname: "example.com",
};

/**
 * A plausible value for a converted schema. `full` also fills optional properties. Callers must validate the
 * result: free-form patterns can't be satisfied in general.
 */
export function sample(schema: Dict, options: { full: boolean; name?: string }, depth = 0): any {
  if (schema.examples?.length) return schema.examples[0];
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum.find((value: unknown) => value !== null) ?? null;
  if (schema.default !== undefined && schema.default !== null) return schema.default;
  if (schema.anyOf) {
    const { anyOf, ...base } = schema;
    const variant = anyOf.find((item: Dict) => item.type !== "null") ?? {};
    return sample(base.properties || variant.properties ? merge(base, variant) : { ...base, ...variant }, options, depth);
  }
  const type = [schema.type].flat().find((item) => item && item !== "null") ?? (schema.properties ? "object" : "string");
  switch (type) {
    case "object": {
      const out: Dict = {};
      const required = new Set(schema.required ?? []);
      for (const [name, child] of Object.entries<Dict>(schema.properties ?? {})) {
        if (required.has(name) || (options.full && depth < 3)) out[name] = sample(child, { ...options, name }, depth + 1);
      }
      if (!Object.keys(out).length && options.full && isObject(schema.additionalProperties)) out.key = sample(schema.additionalProperties, options, depth + 1);
      return out;
    }
    case "array": {
      const count = Math.max(schema.minItems ?? 0, options.full || depth === 0 ? 1 : 0);
      const item = sample(schema.items ?? {}, options, depth + 1);
      return Array.from({ length: Math.min(count, 5) }, () => item);
    }
    case "integer":
    case "number": {
      const step = schema.multipleOf ?? 1;
      let value = Math.max(step, schema.minimum ?? step, (schema.exclusiveMinimum ?? 0) + step);
      const max = schema.maximum ?? (schema.exclusiveMaximum !== undefined ? schema.exclusiveMaximum - step : undefined);
      if (max !== undefined && value > max) value = schema.minimum ?? max;
      return type === "integer" ? Math.ceil(value) : value;
    }
    case "boolean":
      return true;
    default: {
      if (schema.format && STRING_SAMPLES[schema.format]) return STRING_SAMPLES[schema.format];
      if (schema.pattern) {
        const pattern = new RegExp(schema.pattern, "u");
        const match = ["example", "1", "A", "AB", "ABC", "2025-01-15", "a1b2c3", "USD", "en-US", "#ffffff", "+15550100", "1.0.0", "1,2"].find((item) => pattern.test(item));
        if (match) return match;
      }
      let value = options.name ? `example-${options.name}` : "example";
      if (schema.maxLength !== undefined) value = value.slice(0, schema.maxLength);
      return value.padEnd(schema.minLength ?? 0, "x");
    }
  }
}
