import { sleep, withDeadline } from './async.js';
import { errorMessage, truncate } from './text.js';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
    where: string,
  ) {
    super(`${where} returned HTTP ${status}${body ? `: ${truncate(body.replace(/\s+/g, ' '), 240)}` : ''}`);
    this.name = 'HttpError';
  }
}

export class NetworkError extends Error {
  constructor(where: string, cause: unknown) {
    const code = (cause as { cause?: { code?: string } })?.cause?.code;
    super(`could not reach ${where}${code ? ` (${code})` : `: ${errorMessage(cause)}`}`);
    this.name = 'NetworkError';
  }
}

export interface RequestOptions {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  signal: AbortSignal;
  timeoutMs: number;
  maxRetries: number;
  shouldRetry: (error: HttpError | NetworkError) => boolean;
  baseDelayMs?: number;
}

const MAX_BACKOFF_MS = 30_000;

/** Sends a JSON request with a per-attempt deadline and exponential backoff. */
export async function requestText(options: RequestOptions): Promise<{ text: string; contentType: string }> {
  const { url, method = 'POST', headers = {}, body, signal, timeoutMs, maxRetries, shouldRetry } = options;
  const where = describeUrl(url);
  const baseDelay = options.baseDelayMs ?? 500;

  for (let attempt = 0; ; attempt++) {
    let retryAfterMs: number | null = null;
    try {
      return await withDeadline(timeoutMs, signal, async (attemptSignal) => {
        let response: Response;
        try {
          response = await fetch(url, {
            method,
            headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
            ...(body === undefined || method === 'GET' ? {} : { body: JSON.stringify(body) }),
            signal: attemptSignal,
          });
        } catch (error) {
          attemptSignal.throwIfAborted();
          throw new NetworkError(where, error);
        }
        const text = await response.text();
        if (!response.ok) {
          retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
          throw new HttpError(response.status, text, where);
        }
        return { text, contentType: response.headers.get('content-type') ?? '' };
      });
    } catch (error) {
      const retryable = (error instanceof HttpError || error instanceof NetworkError) && shouldRetry(error);
      if (!retryable || attempt >= maxRetries) throw error;
      const backoff = baseDelay * 2 ** attempt * (0.75 + Math.random() * 0.5);
      await sleep(Math.min(retryAfterMs ?? backoff, MAX_BACKOFF_MS), signal);
    }
  }
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

/** URL without credentials or query string, safe to print and to store in reports. */
export function describeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return 'the configured URL';
  }
}
