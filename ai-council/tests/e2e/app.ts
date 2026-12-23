import { type Page, test as base, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { type ModelServer, startModelServer } from "../helpers/model-server";

export { expect };
export const PROBLEM = "Should I sell homemade pickles online from Vijayawada with ₹50,000 and 10 hours a week?";

interface App {
  url: string;
  model: ModelServer;
}

/**
 * Starts the production build. `env` is added to an otherwise clean
 * environment, so keys on this computer can never leak into a test.
 */
export function withApp(env: Record<string, string> = {}, options: { connected?: boolean } = {}) {
  return base.extend<{ problems: string[] }, { app: App }>({
    app: [
      async ({}, use) => {
        if (!existsSync(".next/BUILD_ID")) throw new Error("Run `npm run build` before the end-to-end tests.");
        const model = await startModelServer({ delayMs: 8 });
        const data = mkdtempSync(path.join(tmpdir(), "council-e2e-"));
        const port = await freePort();
        const server = spawn(process.execPath, ["scripts/serve.mjs", "start"], {
          stdio: ["ignore", "ignore", "pipe"],
          env: {
            PATH: process.env.PATH,
            HOME: data,
            NODE_ENV: "production",
            NEXT_TELEMETRY_DISABLED: "1",
            PORT: String(port),
            DATA_DIR: data,
            ...(options.connected === false ? {} : { COMPATIBLE_BASE_URL: model.url }),
            LLM_MAX_PER_MINUTE: "10000",
            DEMO_WORD_DELAY_MS: "1",
            ...env,
          },
        });
        let errors = "";
        server.stderr!.on("data", (chunk) => (errors += chunk));
        const url = `http://localhost:${port}`;
        for (let i = 0; !(await fetch(`${url}/api/health`).then((r) => r.ok, () => false)); i++) {
          if (i > 150 || server.exitCode !== null) throw new Error(`The app did not start. ${errors}`);
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
        await use({ url, model });
        const stopped = new Promise((resolve) => server.once("exit", resolve));
        server.kill("SIGTERM");
        await stopped;
        await model.close();
        rmSync(data, { recursive: true, force: true });
      },
      { scope: "worker", timeout: 60_000 },
    ],
    baseURL: ({ app }, provide) => provide(app.url),
    // Any script error, or anything the security policy blocks, fails the test.
    problems: [
      async ({ page, app }, use) => {
        const problems: string[] = [];
        page.on("pageerror", (error) => problems.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error" && !/Failed to load resource/.test(message.text())) problems.push(message.text());
        });
        app.model.reset();
        await use(problems);
        expect(problems).toEqual([]);
      },
      { auto: true },
    ],
  });
}

/** Picks the custom endpoint and the test model, the way a person would. */
export async function connect(page: Page): Promise<void> {
  await page.goto("/settings");
  await page.getByText("Custom", { exact: true }).click();
  await page.getByRole("button", { name: /^Test model/ }).click();
  await page.getByRole("button", { name: "Test the connection" }).click();
  await expect(page.getByText("It works")).toBeVisible();
}

export async function submit(page: Page, problem = PROBLEM): Promise<void> {
  await page.goto("/new");
  await page.getByLabel("What do you need to decide?").fill(problem);
  await page.getByRole("button", { name: "Brief the Chairman" }).click();
  await page.waitForURL(/\/session\//);
}

/** Nothing may be wider than the screen of a phone. */
export async function fitsTheScreen(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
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
