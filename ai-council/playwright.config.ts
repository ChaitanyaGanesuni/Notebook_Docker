import { defineConfig, devices } from "@playwright/test";

/**
 * Every test file starts its own copy of the built app, with its own database
 * and its own stand-in model, so files run side by side. Run `npm run build` first.
 */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 3,
  reporter: [["list"]],
  use: {
    ...devices["Pixel 7"],
    // Points at a browser that is already installed, instead of the one Playwright downloads.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
    // A wrong selector should fail in seconds, not use up the whole test.
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    trace: "off",
    screenshot: "only-on-failure",
  },
});
