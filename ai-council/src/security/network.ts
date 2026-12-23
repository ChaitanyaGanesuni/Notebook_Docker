import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** True for addresses that must never be reached on behalf of a web page or search result. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return isPrivateAddress(mapped[1]);
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (isIP(ip) === 6) {
    return ip === "::" || ip === "::1" || /^(fc|fd|fe[89ab]|ff|::ffff:|64:ff9b:)/.test(ip);
  }
  return false;
}

export function parsePublicUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || /\.(localhost|local|internal|lan|home|corp)$/.test(host)) return null;
  if (!host.includes(".") && !host.includes(":")) return null;
  if (isPrivateAddress(host)) return null;
  return url;
}

/**
 * Checks a public name does not resolve to a private address. When the server
 * sits behind an outbound proxy it may be unable to resolve names itself; the
 * proxy then resolves and polices the destination.
 */
async function resolvesPublicly(url: URL): Promise<boolean> {
  if (isIP(url.hostname.replace(/^\[|\]$/g, ""))) return true;
  try {
    const addresses = await lookup(url.hostname, { all: true });
    return addresses.length > 0 && addresses.every((a) => !isPrivateAddress(a.address));
  } catch {
    return Boolean(process.env.HTTPS_PROXY || process.env.https_proxy);
  }
}

/** Fetches a public web page with redirects re-checked at every hop and a hard size cap. */
export async function fetchPublicText(
  target: string,
  options: { signal: AbortSignal; maxBytes: number; timeoutMs: number },
): Promise<{ url: string; contentType: string; body: string } | null> {
  const signal = AbortSignal.any([options.signal, AbortSignal.timeout(options.timeoutMs)]);
  let current = target;
  for (let hop = 0; hop < 4; hop++) {
    const url = parsePublicUrl(current);
    if (!url || !(await resolvesPublicly(url))) return null;
    const response = await fetch(url, {
      signal,
      redirect: "manual",
      headers: { "user-agent": "Mozilla/5.0 (compatible; research-reader/1.0)", accept: "text/html,text/plain;q=0.9" },
    });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      await response.body?.cancel();
      if (!next) return null;
      current = new URL(next, url).toString();
      continue;
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !response.body || !/^text\/(html|plain)|application\/xhtml/i.test(contentType)) {
      await response.body?.cancel();
      return null;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < options.maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => undefined);
    return { url: url.toString(), contentType, body: new TextDecoder().decode(Buffer.concat(chunks).subarray(0, options.maxBytes)) };
  }
  return null;
}
