import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

/** Where PostgreSQL's own programs are, or null when it is not installed. */
function binaries(): string | null {
  const root = "/usr/lib/postgresql";
  const versions = existsSync(root) ? readdirSync(root).sort((a, b) => Number(b) - Number(a)) : [];
  const found = versions.map((v) => path.join(root, v, "bin")).find((dir) => existsSync(path.join(dir, "initdb")));
  return found ?? null;
}

export const postgresAvailable = Boolean(process.env.TEST_DATABASE_URL) || binaries() !== null;

/**
 * A throw-away PostgreSQL server. Set TEST_DATABASE_URL to use an empty
 * database of your own instead.
 */
export async function startPostgres(): Promise<{ url: string; stop: () => void }> {
  if (process.env.TEST_DATABASE_URL) return { url: process.env.TEST_DATABASE_URL, stop: () => undefined };
  const bin = binaries()!;
  const dir = mkdtempSync(path.join(tmpdir(), "council-pg-"));
  // PostgreSQL refuses to run as root, as containers often do.
  const asRoot = process.getuid?.() === 0;
  const user = asRoot ? { uid: Number(execFileSync("id", ["-u", "postgres"])), gid: Number(execFileSync("id", ["-g", "postgres"])) } : {};
  if (asRoot) execFileSync("chown", ["postgres", dir]);
  const data = path.join(dir, "data");
  execFileSync(path.join(bin, "initdb"), ["-D", data, "-U", "council", "--auth=trust", "--no-sync", "-E", "UTF8", "--locale=C.UTF-8"], { ...user, cwd: dir, stdio: "ignore" });
  const port = await freePort();
  const server: ChildProcess = spawn(path.join(bin, "postgres"), ["-D", data, "-p", String(port), "-h", "127.0.0.1", "-k", dir, "-F"], { ...user, cwd: dir, stdio: "ignore" });
  for (let i = 0; ; i++) {
    try {
      execFileSync(path.join(bin, "pg_isready"), ["-h", "127.0.0.1", "-p", String(port), "-q"]);
      break;
    } catch (error) {
      if (i > 100) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  return {
    url: `postgres://council@127.0.0.1:${port}/postgres`,
    stop: () => {
      server.once("exit", () => rmSync(dir, { recursive: true, force: true }));
      server.kill("SIGINT");
    },
  };
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}
