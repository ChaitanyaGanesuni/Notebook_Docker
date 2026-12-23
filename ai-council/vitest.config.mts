import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": `${import.meta.dirname}/src` } },
  test: {
    include: ["tests/{unit,integration}/**/*.test.ts"],
    setupFiles: ["tests/helpers/env.ts"],
    testTimeout: 20_000,
  },
});
