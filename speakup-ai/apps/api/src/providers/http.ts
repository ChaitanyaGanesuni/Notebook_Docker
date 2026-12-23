import { ProviderError, type FailureKind } from './types';

function kindFor(status: number, body: string): FailureKind {
  if (status === 401 || status === 403) return 'AUTH';
  if (status === 429) return 'RATE_LIMIT';
  // Some self-hosted servers answer an unsupported option with 500, although the server itself is fine.
  if (status >= 500 && /response_format|json_schema/.test(body)) return 'REJECTED';
  return status >= 500 ? 'UNREACHABLE' : 'REJECTED';
}

const MESSAGES: Record<FailureKind, string> = {
  AUTH: 'rejected the API key',
  RATE_LIMIT: 'has reached its usage limit',
  TIMEOUT: 'took too long to answer',
  UNREACHABLE: 'could not be reached',
  REJECTED: 'did not accept the request',
  BAD_OUTPUT: 'returned something unusable',
};

export const providerError = (provider: string, label: string, kind: FailureKind) => new ProviderError(provider, kind, `${label} ${MESSAGES[kind]}.`);

/** fetch with a deadline and errors reduced to a safe, typed form. The deadline covers streaming the body too. */
export async function callProvider(provider: { id: string; label: string }, url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw providerError(provider.id, provider.label, (err as Error).name === 'TimeoutError' ? 'TIMEOUT' : 'UNREACHABLE');
  }
  if (!res.ok) {
    // Logged for the operator, trimmed; providers do not echo credentials in error bodies, but they can echo input, so keep it short.
    const body = (await res.text().catch(() => '')).slice(0, 2000);
    console.warn(`[${provider.id}] HTTP ${res.status}: ${body.slice(0, 300)}`);
    throw providerError(provider.id, provider.label, kindFor(res.status, body));
  }
  return res;
}
