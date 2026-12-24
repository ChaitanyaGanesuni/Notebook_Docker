import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Runs the built dashboard on the real service with an empty database. Run `pnpm build` first.
// The configuration is loaded again in every worker, so the folder is remembered here.
const data = (process.env.VOICEFLOW_E2E_DIR ??= mkdtempSync(join(tmpdir(), "voiceflow-e2e-")));
const port = 8123;
export const env = { VOICEFLOW_DATABASE_URL: `sqlite:///${data}/e2e.db`, VOICEFLOW_PORT: String(port), VOICEFLOW_ENV: "development" };

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: "list",
  timeout: 30_000,
  use: { actionTimeout: 8_000, baseURL: `http://127.0.0.1:${port}`, contextOptions: { reducedMotion: "reduce" } },
  webServer: {
    command: "uv run --no-sync python -m voiceflow_api.cli migrate && uv run --no-sync python -m voiceflow_api",
    cwd: "../../services",
    env,
    url: `http://127.0.0.1:${port}/api/v1/health`,
  },
});
