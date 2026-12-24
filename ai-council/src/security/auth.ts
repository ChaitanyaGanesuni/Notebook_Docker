import { safeEqual, sign } from "./secrets";

export const COOKIE_NAME = "council_access";
export const LOCAL_OWNER = "local";
const SESSION_DAYS = 30;

/**
 * Who may use this server.
 * - Nothing set: single-user local mode. Only loopback host names are served.
 * - APP_PASSCODE: one owner, one passcode.
 * - APP_USERS="asha:pass1,ravi:pass2": separate owners who cannot see each other's work.
 */
export function configuredUsers(): Map<string, string> {
  const users = new Map<string, string>();
  for (const pair of (process.env.APP_USERS ?? "").split(",")) {
    const at = pair.indexOf(":");
    if (at > 0 && pair.slice(at + 1).trim()) users.set(pair.slice(0, at).trim().toLowerCase(), pair.slice(at + 1).trim());
  }
  if (process.env.APP_PASSCODE) users.set(LOCAL_OWNER, process.env.APP_PASSCODE);
  return users;
}

export function authRequired(): boolean {
  return configuredUsers().size > 0;
}

/** Returns the owner a passcode belongs to, or null. */
export function checkPasscode(name: string | undefined, passcode: string): string | null {
  const users = configuredUsers();
  if (name) {
    const expected = users.get(name.trim().toLowerCase());
    // Compare anyway so a wrong name takes as long as a wrong passcode.
    return safeEqual(passcode, expected ?? `\u0000${passcode}`) && expected ? name.trim().toLowerCase() : null;
  }
  const expected = users.get(LOCAL_OWNER);
  return expected && safeEqual(passcode, expected) ? LOCAL_OWNER : null;
}

/** The passcode is part of what is signed, so changing it signs everyone out. */
function signature(owner: string, expires: string): string {
  return sign(`${owner}|${expires}|${configuredUsers().get(owner) ?? ""}`, "cookie");
}

export function issueCookie(owner: string, now = Date.now()): { value: string; maxAge: number } {
  const maxAge = SESSION_DAYS * 86_400;
  const expires = String(Math.floor(now / 1000) + maxAge);
  return { value: `${Buffer.from(owner).toString("base64url")}.${expires}.${signature(owner, expires)}`, maxAge };
}

export function readCookie(value: string | undefined, now = Date.now()): string | null {
  const [rawOwner, expires, mac] = value?.split(".") ?? [];
  if (!rawOwner || !expires || !mac) return null;
  const owner = Buffer.from(rawOwner, "base64url").toString("utf8");
  if (!configuredUsers().has(owner) || Number(expires) * 1000 < now) return null;
  return safeEqual(mac, signature(owner, expires)) ? owner : null;
}

const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?$/i;

export type Access =
  | { ok: true; owner: string }
  | { ok: false; status: 401 | 403; code: "login_required" | "not_local" | "cross_site"; message: string };

/** The single decision point for every page and API request. */
export function authorise(request: { method: string; headers: Headers; cookie: string | undefined }): Access {
  const host = request.headers.get("host") ?? "";
  const forwarded = request.headers.get("x-forwarded-host");

  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        // An opaque origin ("null") never matches.
      }
      if (originHost !== host && originHost !== forwarded) {
        return { ok: false, status: 403, code: "cross_site", message: "This request came from another website." };
      }
    }
  }

  if (!authRequired()) {
    // A proxy or tunnel on this device can pass on requests from the internet as "localhost". It names the real address here.
    const local = LOOPBACK.test(host) && (!forwarded || LOOPBACK.test(forwarded));
    if (process.env.ALLOW_UNAUTHENTICATED === "true" || local) return { ok: true, owner: LOCAL_OWNER };
    return {
      ok: false,
      status: 403,
      code: "not_local",
      message: "This server has no passcode, so it only answers on localhost. Set APP_PASSCODE to use it from other devices.",
    };
  }
  const owner = readCookie(request.cookie);
  return owner
    ? { ok: true, owner }
    : { ok: false, status: 401, code: "login_required", message: "Enter your passcode to continue." };
}
