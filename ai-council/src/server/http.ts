import type { NextRequest } from "next/server";
import { z } from "zod";
import { database } from "@/database";
import { Repository } from "@/database/repository";
import { CouncilError, toSessionError } from "@/providers/errors";
import { authorise, COOKIE_NAME } from "@/security/auth";
import { hitLimit } from "@/security/rate-limit";
import type { PublicErrorKind } from "@/lib/types";

/** An expected failure with a message that is safe and useful to show. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const notFound = (what = "session") => new ApiError(404, "not_found", `This ${what} does not exist or was deleted.`);

export interface Context<P> {
  request: NextRequest;
  repo: Repository;
  params: P;
}

interface Options {
  /** Requests per minute for each owner. */
  perMinute?: number;
}

const STATUS_FOR_KIND: Partial<Record<PublicErrorKind, number>> = {
  missing_credentials: 409,
  auth: 502,
  billing: 502,
  rate_limit: 503,
  overloaded: 503,
  timeout: 504,
  network: 502,
  bad_request: 400,
  model_not_found: 409,
  budget_exceeded: 409,
};

/**
 * Wraps every API handler: checks access, applies request limits, opens a
 * repository that can only see this owner's data, and turns failures into
 * JSON without leaking internals. The proxy checks access too. This is the
 * check that counts.
 */
export function route<P = Record<string, never>>(handler: (context: Context<P>) => Promise<Response>, options: Options = {}) {
  return async (request: NextRequest, context: { params: Promise<P> }): Promise<Response> => {
    try {
      const access = authorise({ method: request.method, headers: request.headers, cookie: request.cookies.get(COOKIE_NAME)?.value });
      if (!access.ok) return fail(access.status, access.code, access.message);

      const bucket = options.perMinute ? `${request.method} ${new URL(request.url).pathname}` : "all";
      const rate = hitLimit(`${access.owner}|${bucket}`, options.perMinute ?? 300, 60_000);
      if (!rate.allowed) {
        return fail(429, "too_many_requests", `Too many requests. Try again in ${rate.retryAfterSeconds} seconds.`, undefined, { "Retry-After": String(rate.retryAfterSeconds) });
      }
      return await handler({ request, repo: new Repository(await database(), access.owner), params: await context.params });
    } catch (error) {
      return toResponse(error);
    }
  };
}

export function toResponse(error: unknown): Response {
  if (error instanceof ApiError) return fail(error.status, error.code, error.message, error.details);
  if (error instanceof CouncilError) {
    const { message, hint } = toSessionError(error);
    return fail(STATUS_FOR_KIND[error.kind] ?? 500, error.kind, message, { hint });
  }
  console.error("Unhandled API error:", error);
  return fail(500, "internal", "Something went wrong on the server. Nothing was changed.");
}

export function fail(status: number, code: string, message: string, details?: Record<string, unknown>, headers?: HeadersInit): Response {
  return Response.json({ error: { code, message, ...details } }, { status, headers });
}

/** Reads and validates a JSON body, refusing anything larger than `maxBytes` before parsing it. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>, maxBytes = 64_000): Promise<T> {
  const tooLarge = () => new ApiError(413, "too_large", `That is too large. The limit is ${Math.round(maxBytes / 1000)} KB.`);
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw tooLarge();
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(value);
    }
  }
  let data: unknown;
  try {
    data = size === 0 ? {} : JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "invalid_json", "The request was not valid JSON.");
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(422, "invalid_input", issue.message, { field: issue.path.join(".") });
  }
  return parsed.data;
}
