import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Every test file gets its own data folder and starts with no credentials. */
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "council-test-"));
process.env.APP_SECRET = "test-secret-that-is-long-enough";
process.env.DEMO_WORD_DELAY_MS = "0";
for (const name of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE", "OPENROUTER_API_KEY", "COMPATIBLE_API_KEY", "COMPATIBLE_BASE_URL", "ANTHROPIC_BASE_URL", "OPENROUTER_BASE_URL", "TAVILY_BASE_URL", "BRAVE_BASE_URL", "WIKIPEDIA_BASE_URL", "SEARXNG_URL", "ALLOW_UNAUTHENTICATED", "ALLOW_PRIVATE_ENDPOINTS", "TAVILY_API_KEY", "BRAVE_API_KEY", "DATABASE_URL", "APP_PASSCODE", "APP_USERS"]) {
  delete process.env[name];
}
