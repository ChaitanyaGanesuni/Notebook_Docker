import { spawn } from "cross-spawn";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { type Dict, UserError } from "./types.ts";

export const CLIENTS = ["claude-desktop", "cursor", "claude-code"] as const;
export type ClientName = (typeof CLIENTS)[number];

export function configPath(client: "claude-desktop" | "cursor", platform = process.platform, home = homedir(), env = process.env): string {
  if (client === "cursor") return path.join(home, ".cursor", "mcp.json");
  const file = path.join("Claude", "claude_desktop_config.json");
  if (platform === "darwin") return path.join(home, "Library", "Application Support", file);
  if (platform === "win32") return path.join(env.APPDATA ?? path.join(home, "AppData", "Roaming"), file);
  return path.join(env.XDG_CONFIG_HOME ?? path.join(home, ".config"), file);
}

/** Use this exact node: GUI apps don't see PATH changes made by nvm, fnm or a shell profile. */
export const launchCommand = (dir: string) => ({ command: process.execPath, args: [path.join(path.resolve(dir), "src", "index.js")] });

/** Add or update one entry in a client's MCP config, leaving everything else as it was. */
export async function addToConfig(file: string, name: string, dir: string, force: boolean): Promise<void> {
  const existing = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  let config: Dict = {};
  if (existing?.trim()) {
    try {
      config = JSON.parse(existing);
    } catch {
      throw new UserError(`${file} isn't valid JSON, so it was left alone. Fix it, or add the server by hand.`);
    }
  }
  const entry = launchCommand(dir);
  const current = config.mcpServers?.[name];
  if (current && !force && current.args?.[0] !== entry.args[0]) {
    throw new UserError(`${file} already has a different server called "${name}". Pass --force to replace it, or compile with another --name.`);
  }
  config.mcpServers = { ...config.mcpServers, [name]: { ...current, ...entry } };
  await mkdir(path.dirname(file), { recursive: true });
  if (existing !== undefined) await copyFile(file, `${file}.bak`);
  // Write then rename, so a crash can't leave a client with half a config.
  await writeFile(`${file}.tmp`, `${JSON.stringify(config, null, 2)}\n`);
  await rename(`${file}.tmp`, file);
}

/** Whether a client's config already launches this server. Claude Code keeps its own, so it's never known here. */
export async function isInstalled(client: ClientName, name: string, dir: string): Promise<boolean> {
  if (client === "claude-code") return false;
  try {
    return JSON.parse(await readFile(configPath(client), "utf8")).mcpServers?.[name]?.args?.[0] === launchCommand(dir).args[0];
  } catch {
    return false;
  }
}

export async function installClient(client: ClientName, name: string, dir: string, force: boolean): Promise<string> {
  if (client === "claude-code") {
    const { command, args } = launchCommand(dir);
    const code = await new Promise((resolve, reject) => {
      spawn("claude", ["mcp", "add", "--scope", "user", name, "--", command, ...args], { stdio: ["ignore", "ignore", "inherit"] })
        .on("error", () => reject(new UserError("Claude Code isn't installed (no `claude` on PATH).")))
        .on("close", resolve);
    });
    if (code !== 0) throw new UserError(`\`claude mcp add\` failed. If "${name}" is already registered, run: claude mcp remove --scope user ${name}`);
    return "Claude Code: ready in new sessions";
  }
  const file = configPath(client);
  await addToConfig(file, name, dir, force);
  return client === "cursor" ? `Cursor: added to ${file}` : `Claude Desktop: added to ${file}. Quit and reopen the app to load it`;
}

export function parseClients(value: string): ClientName[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean).map((item) => {
    if (!(CLIENTS as readonly string[]).includes(item)) throw new UserError(`Unknown client "${item}". Choose from ${CLIENTS.join(", ")}.`);
    return item as ClientName;
  });
}
