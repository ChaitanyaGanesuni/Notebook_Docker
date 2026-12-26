import http from "node:http";
import { UserError } from "../types.ts";

const MAX_BYTES = 60 * 1024 * 1024;

export const isUrl = (source: string) => /^https?:\/\//i.test(source);

/** Older Node versions ignore HTTPS_PROXY unless told otherwise, and then fail with a misleading DNS error. */
export function proxyHint(env = process.env, supported = "setGlobalProxyFromEnv" in http): string {
  const proxied = env.HTTPS_PROXY || env.https_proxy;
  return proxied && !supported && !env.NODE_USE_ENV_PROXY
    ? "\nThis Node ignores HTTPS_PROXY by default. Set NODE_USE_ENV_PROXY=1 and try again (needs Node 22.21 or newer)."
    : "";
}

export interface Fetched {
  url: string;
  text: string;
  contentType: string;
}

/** GET a page. Returns undefined on an HTTP error when `optional`, since we probe for specs a lot. */
export async function fetchText(url: string, options: { optional?: boolean; timeoutMs?: number } = {}): Promise<Fetched | undefined> {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": "mcp-compile", accept: "application/json, application/yaml, text/html;q=0.9, */*;q=0.8" },
      signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (options.optional) return undefined;
      throw new UserError(`${url} returned HTTP ${response.status}. Check the URL, or download the spec and pass the file path.`);
    }
    if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) {
      throw new UserError(`${url} is larger than ${MAX_BYTES / 1024 / 1024} MB.`);
    }
    return { url: response.url || url, text: await response.text(), contentType: response.headers.get("content-type") ?? "" };
  } catch (error) {
    if (options.optional) return undefined;
    if (error instanceof UserError) throw error;
    const cause = (error as Error).cause as Error | undefined;
    throw new UserError(`Could not fetch ${url}: ${cause?.message || (error as Error).message}${proxyHint()}`);
  }
}
