import { spawn } from "cross-spawn";
import { createInterface } from "node:readline";
import { UserError } from "./types.ts";

function run(command: string, args: string[], cwd: string, onLine?: (line: string) => void): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    // Inheriting a parent test runner's context makes nested `node --test` report nothing.
    const { NODE_TEST_CONTEXT: _, ...env } = process.env;
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    if (onLine) createInterface({ input: child.stdout! }).on("line", onLine);
    child.stdout!.on("data", (chunk) => (output += chunk));
    child.stderr!.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
}

export async function installDependencies(dir: string): Promise<void> {
  const { code, output } = await run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], dir);
  if (code !== 0) throw new UserError(`npm install failed in ${dir}:\n${output.trim().slice(-1500)}`);
}

export interface TestRun {
  passed: number;
  failed: number;
  output: string;
}

export async function runTests(dir: string, onTest?: (name: string, ok: boolean) => void): Promise<TestRun> {
  const onLine = (line: string) => {
    const [, not, name] = /^\s*(not )?ok \d+ - (.+)$/.exec(line) ?? [];
    if (name && !name.endsWith(".test.js")) onTest?.(name, !not);
  };
  const { code, output } = await run(process.execPath, ["--test", "--test-reporter=tap", "test/tools.test.js"], dir, onLine);
  const count = (label: string) => Number(new RegExp(`^# ${label} (\\d+)$`, "m").exec(output)?.[1] ?? 0);
  const [passed, failed] = [count("pass"), count("fail")];
  // A crash before any test runs exits non-zero with nothing counted.
  return { passed, failed: code !== 0 && failed === 0 ? 1 : failed, output };
}

/** The first few failing tests, without TAP noise. */
export function describeFailures(output: string, limit = 5): string {
  const failures = [...output.matchAll(/^\s*not ok \d+ - (.+)\n([\s\S]*?)^\s*\.\.\.$/gm)]
    .filter((match) => !/\.test\.js$/.test(match[1]!))
    .map((match) => `  ✗ ${match[1]}\n    ${/error: (?:\|-\n\s*)?(.+)/.exec(match[2]!)?.[1] ?? ""}`);
  return failures.length ? failures.slice(0, limit).join("\n") + (failures.length > limit ? `\n  … and ${failures.length - limit} more` : "") : output.trim().slice(-1500);
}
