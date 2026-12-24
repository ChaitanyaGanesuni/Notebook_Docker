// Starts Next.js on a safe address. Without a passcode the app listens only on
// this device. With one, it also listens on the local network.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";

const mode = process.argv[2] === "dev" ? "dev" : "start";
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // The file is optional.
  }
}

const open = Boolean(process.env.APP_PASSCODE || process.env.APP_USERS || process.env.ALLOW_UNAUTHENTICATED === "true");
const host = process.env.HOST ?? (open ? "0.0.0.0" : "127.0.0.1");
const port = process.env.PORT ?? "3000";

const loopback = ["127.0.0.1", "localhost", "::1"].includes(host);
if (!open && !loopback) {
  console.error(`HOST is ${host}, but no passcode is set. Set APP_PASSCODE before other devices can reach AI Council.`);
  process.exit(1);
}

console.log(`\n  AI Council\n  On this device:  http://localhost:${port}`);
if (!loopback && !existsSync("server.js")) {
  for (const list of Object.values(networkInterfaces())) {
    for (const address of list ?? []) {
      if (address.family === "IPv4" && !address.internal) console.log(`  On your network: http://${address.address}:${port}`);
    }
  }
} else if (loopback) {
  console.log("  Other devices are blocked. Set APP_PASSCODE to allow them.");
}
console.log("");

// Containers hold only the traced build, which brings its own small server.
const args = existsSync("server.js") ? ["server.js"] : ["node_modules/next/dist/bin/next", mode, "--hostname", host, "--port", port];
// Node reaches the internet directly unless told to use the network's proxy. Local services never go through it.
const proxied = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"].some((name) => process.env[name]);
const noProxy = [process.env.NO_PROXY ?? process.env.no_proxy, "localhost", "127.0.0.1", "::1"].filter(Boolean).join(",");
const proxy = proxied ? { NODE_USE_ENV_PROXY: "1", NO_PROXY: noProxy, no_proxy: noProxy } : {};

const next = spawn(process.execPath, args, {
  stdio: "inherit",
  env: { ...process.env, ...proxy, HOSTNAME: host, PORT: port, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --disable-warning=ExperimentalWarning`.trim() },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => next.kill(signal));
next.on("exit", (code) => process.exit(code ?? 0));
