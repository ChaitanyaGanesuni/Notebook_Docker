/** Any JSON Schema or OpenAPI object. Specs are untrusted input, so nothing in here is assumed present. */
export type Dict = Record<string, any>;

export interface Param {
  name: string;
  in: "path" | "query" | "header" | "cookie";
  required: boolean;
  description: string;
  schema: Dict;
  style?: string;
  explode?: boolean;
  /** Path params that may contain slashes, such as a file path. */
  multiSegment?: boolean;
}

export interface Body {
  contentType: string;
  required: boolean;
  description: string;
  schema: Dict;
  encoding: Dict;
}

export interface Operation {
  /** Stable identity, e.g. `GET /pets/{id}`. */
  key: string;
  operationId?: string;
  method: string;
  path: string;
  tag: string;
  summary: string;
  description: string;
  deprecated: boolean;
  params: Param[];
  body?: Body;
  response?: { status: number; contentType: string; schema?: Dict; example?: unknown };
  /** Alternatives; each is a set of auth scheme ids that must be used together. Empty = no auth; a last `[]` = optional. */
  security: string[][];
  /** Constant headers the API requires on this call (from Postman collections). */
  headers: Record<string, string>;
}

export interface AuthScheme {
  kind: "bearer" | "basic" | "header" | "query" | "cookie";
  /** Header, query or cookie name for the api-key kinds. */
  name?: string;
  /** Environment variables holding the credential. Basic auth uses two. */
  env: string[];
  /** The spec declared no auth; this is a convenience so a token can still be supplied. */
  inferred?: boolean;
}

export interface Api {
  title: string;
  version: string;
  description: string;
  baseUrl: string;
  source: string;
  auth: Record<string, AuthScheme>;
  operations: Operation[];
  /** Used to resolve `$ref`s in operation schemas. */
  doc: Dict;
}

/** How a tool argument maps onto the HTTP request. This is what the generated server executes. */
export interface ParamBinding {
  arg: string;
  name: string;
  in: Param["in"];
  style?: string;
  explode?: boolean;
  multiSegment?: boolean;
}

export interface BodyBinding {
  type: "json" | "form" | "multipart" | "text" | "binary";
  contentType: string;
  /** Send an empty object when no fields are given, because the API insists on a body. */
  required?: boolean;
  /** Tool argument → body field, when the body object is flattened into the arguments. */
  fields?: Record<string, string>;
  /** Single argument holding the entire body, when it can't be flattened. */
  arg?: string;
  /** Form fields serialised as `a[b][0]=c`. */
  deepFields?: string[];
  /** Multipart fields holding base64 file content. */
  fileFields?: string[];
}

/** One file in the generated project's `tools/` directory. */
export interface Tool {
  name: string;
  title: string;
  description: string;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
  inputSchema: Dict;
  request: {
    method: string;
    path: string;
    accept: string;
    headers?: Record<string, string>;
    params: ParamBinding[];
    body?: BodyBinding;
    security: string[][];
  };
}

export interface ExpectedRequest {
  method: string;
  path: string;
  query: [string, string][];
  headers: Record<string, string>;
  /** Parsed JSON, sorted form pairs, or raw text, depending on `bodyType`. */
  body?: unknown;
  bodyType?: BodyBinding["type"];
}

/** One generated unit test: call the tool with `args`, expect exactly `request` upstream. */
export interface TestCase {
  name: string;
  args: Dict;
  request: ExpectedRequest;
  response: { status: number; contentType: string; body: unknown };
}

export interface CompiledTool {
  tool: Tool;
  op: Operation;
  cases: TestCase[];
}

/** A failure the user can act on. Printed without a stack trace. */
export class UserError extends Error {}
