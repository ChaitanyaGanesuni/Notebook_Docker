#!/usr/bin/env node
import { existsSync } from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { serveStdio } from "@modelcontextprotocol/server/stdio";

// Desktop apps don't inherit your shell's environment, so credentials can live in .env beside this project.
const envFile = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
http.setGlobalProxyFromEnv?.(); // honour HTTPS_PROXY where Node supports it

const { api, createServer, tools } = await import("./server.js");
serveStdio(() => createServer());
console.error(`${api.name}: ${tools.length} tools ready on stdio`); // stdout carries the protocol
