import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export function dataDir(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR ?? "data");
}

let cached: Buffer | null = null;

/**
 * The server's root secret. APP_SECRET wins. Otherwise one is generated once
 * and kept in the data folder, readable only by the user running the server.
 */
export function appSecret(): Buffer {
  if (process.env.APP_SECRET) {
    if (process.env.APP_SECRET.length < 16) throw new Error("APP_SECRET must be at least 16 characters long.");
    return createHash("sha256").update(process.env.APP_SECRET).digest();
  }
  if (cached) return cached;
  const file = path.join(dataDir(), "secret.key");
  if (!existsSync(file)) {
    mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
    try {
      writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  cached = Buffer.from(readFileSync(file, "utf8").trim(), "hex");
  return cached;
}

function subkey(purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", appSecret(), "ai-council", purpose, 32));
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", subkey("vault"), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

/** Returns null when the value cannot be decrypted, for example after APP_SECRET changed. */
export function decryptSecret(stored: string): string | null {
  const [version, iv, tag, body] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !body) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", subkey("vault"), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function sign(value: string, purpose: string): string {
  return createHmac("sha256", subkey(purpose)).update(value).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}
