import type { ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { spawn } from "cross-spawn"; // plain spawn can't run npm's .cmd shims on Windows
import type { Dict } from "../types.ts";
import { partialJson } from "./partial.ts";

export interface ClaudeOptions {
  /** Passed to `claude --model`. Unset means whatever model the user's Claude Code is set to. */
  model?: string;
  timeoutMs?: number;
}

export class ClaudeError extends Error {}

/** Totals across a compile, for the final report. */
export const usage = { calls: 0, costUsd: 0 };

/** Claude must not outlive us: it would carry on spending the user's quota with nobody to read the answer. */
const running = new Set<ChildProcess>();
process.on("exit", () => running.forEach((child) => child.kill()));

export function runClaude(args: string[], stdin: string, options: { timeoutMs: number; cwd?: string; onLine?: (line: string) => void }): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.CLAUDE_BIN || "claude", args, {
      cwd: options.cwd ?? tmpdir(), // away from the user's project, so its CLAUDE.md can't steer the output
      stdio: ["pipe", "pipe", "pipe"],
    });
    running.add(child);
    child.on("exit", () => running.delete(child));
    let stdout = "";
    let stderr = "";
    let pending = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new ClaudeError(`Claude Code didn't finish within ${options.timeoutMs / 1000}s`));
    }, options.timeoutMs);
    child.stdout!.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
      if (!options.onLine) return;
      const lines = (pending + chunk).split("\n");
      pending = lines.pop() ?? "";
      lines.filter(Boolean).forEach(options.onLine);
    });
    child.stderr!.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(new ClaudeError(error.code === "ENOENT" ? "Claude Code isn't installed (no `claude` on PATH)" : error.message));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      // With JSON output, errors such as "not logged in" arrive on stdout with a non-zero exit.
      if (code === 0 || stdout.trimStart().startsWith("{")) resolve(stdout);
      else reject(new ClaudeError((stderr || stdout).trim().slice(0, 300) || `claude exited with code ${code}`));
    });
    child.stdin!.on("error", () => {}); // the child may exit before reading everything
    child.stdin!.end(stdin);
  });
}

/**
 * One structured-output call to headless Claude Code.
 *
 * API docs are untrusted text, so the model gets no tools, no MCP servers and none of the user's settings:
 * the worst a hostile spec can do is produce a bad string, and callers validate those.
 * Keep `system` and `schema` short: they travel as arguments, which Windows caps at 8 KB. Bulk goes in `prompt`.
 * `onPartial` gets the answer as far as it's been written, for showing progress. Only the returned value is validated.
 */
export async function askClaude<T>(system: string, prompt: string, schema: Dict, options: ClaudeOptions, onPartial?: (soFar: any) => void): Promise<T> {
  const args = [
    "-p",
    ...(onPartial ? ["--output-format", "stream-json", "--verbose", "--include-partial-messages"] : ["--output-format", "json"]),
    "--json-schema", JSON.stringify(schema),
    "--system-prompt", system,
    "--tools", "",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--no-session-persistence",
    "--effort", "low",
    ...(options.model ? ["--model", options.model] : []),
  ];
  let written = "";
  let last = "";
  const onLine = (line: string) => {
    last = line;
    if (!line.startsWith('{"type":"stream_event"')) return;
    const { event } = JSON.parse(line);
    // A second block means Claude Code rejected the first and asked again, so start over.
    if (event.type === "content_block_start") written = "";
    if (event.delta?.type !== "input_json_delta") return;
    written += event.delta.partial_json;
    onPartial!(partialJson(written) ?? {});
  };
  const output = await runClaude(args, prompt, { timeoutMs: options.timeoutMs ?? 120_000, onLine: onPartial && onLine });
  let result: Dict;
  try {
    result = JSON.parse(onPartial ? (output.trimEnd().split("\n").findLast((line) => line.startsWith('{"type":"result"')) ?? last) : output);
  } catch {
    throw new ClaudeError(`Unreadable output from Claude Code: ${output.slice(0, 200)}`);
  }
  usage.calls++;
  usage.costUsd += Number(result.total_cost_usd) || 0;
  if (result.is_error) throw new ClaudeError(String(result.result ?? result.subtype ?? "Claude Code reported an error").slice(0, 300));
  if (typeof result.structured_output !== "object" || result.structured_output === null) throw new ClaudeError("Claude Code returned no structured output");
  return result.structured_output as T;
}

/** Run tasks with bounded concurrency; each `claude` process uses a couple of hundred MB. */
export async function pool<T, R>(items: T[], limit: number, task: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await task(items[index]!, index);
      }
    }),
  );
  return results;
}
