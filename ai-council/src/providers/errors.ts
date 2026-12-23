import type { PublicErrorKind, SessionError, Stage } from "@/lib/types";

const RETRYABLE: ReadonlySet<PublicErrorKind> = new Set([
  "rate_limit",
  "overloaded",
  "timeout",
  "network",
  "server",
]);

/** Errors no other agent can recover from: the whole run must stop and tell the user. */
const FATAL: ReadonlySet<PublicErrorKind> = new Set([
  "missing_credentials",
  "auth",
  "billing",
  "model_not_found",
  "aborted",
  "budget_exceeded",
]);

export class CouncilError extends Error {
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(
    readonly kind: PublicErrorKind,
    message: string,
    options: { status?: number; retryAfterMs?: number; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "CouncilError";
    this.status = options.status;
    this.retryAfterMs = options.retryAfterMs;
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.kind);
  }

  get fatal(): boolean {
    return FATAL.has(this.kind);
  }
}

const HINTS: Record<PublicErrorKind, string> = {
  missing_credentials: "Add an API key in Settings, or set it in the server environment, then resume.",
  auth: "The provider rejected this API key. Replace it in Settings, then resume.",
  billing: "The provider account is out of credit or has a billing problem. Fix that, then resume.",
  rate_limit: "The provider's rate limit was reached. Wait a little, then resume. Finished work is kept.",
  overloaded: "The provider is overloaded. Resume in a few minutes. Finished work is kept.",
  timeout: "The model took too long. Resume, or pick a faster model in Settings.",
  network: "The server could not reach the provider. Check its connection, then resume.",
  bad_request: "The provider rejected the request. Another model may work better.",
  model_not_found: "This model is not available to your account. Pick another in Settings.",
  refusal: "The model declined to answer. Rewording the problem or using another model may help.",
  truncated: "Replies are being cut off. Raise the output limit per call in Settings, then resume.",
  invalid_output: "The model could not produce a valid structured reply. A stronger model usually fixes this.",
  server: "The provider had an internal error. Resume in a few minutes.",
  aborted: "The meeting was stopped. You can resume it.",
  budget_exceeded: "This meeting reached its spending limit. Raise the limit to resume.",
  quorum_lost: "Too few experts could answer to hold a fair debate. Resume to try them again.",
  internal: "Something went wrong in the app. Resume to try again.",
};

export function toSessionError(error: unknown, stage?: Stage): SessionError {
  if (error instanceof CouncilError) {
    return { kind: error.kind, message: redact(error.message), hint: HINTS[error.kind], stage };
  }
  return { kind: "internal", message: "An unexpected error stopped the meeting.", hint: HINTS.internal, stage };
}

/** Error text from providers can echo parts of a key. Never pass that on. */
export function redact(message: string): string {
  return message
    .replace(/\b(sk|key|tvly|bsa)[-_][A-Za-z0-9_-]{8,}/gi, "[redacted key]")
    .replace(/(bearer\s+)[A-Za-z0-9._-]{8,}/gi, "$1[redacted]")
    .slice(0, 600);
}

export function kindForStatus(status: number): PublicErrorKind {
  if (status === 401) return "auth";
  if (status === 402) return "billing";
  if (status === 403) return "auth";
  if (status === 404) return "model_not_found";
  if (status === 408 || status === 504) return "timeout";
  if (status === 429) return "rate_limit";
  if (status === 503 || status === 529) return "overloaded";
  if (status >= 500) return "server";
  return "bad_request";
}

export function parseRetryAfter(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}
