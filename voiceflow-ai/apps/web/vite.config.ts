import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The API and the dashboard share one address, so the sign-in cookie never crosses sites.
  server: { port: 5173, strictPort: true, proxy: { "/api": "http://127.0.0.1:8000" } },
  // Nothing is put inside the style sheet, because the page only accepts files from its own server.
  build: { target: "es2022", assetsInlineLimit: 0 },
  // The pages are tested in a real browser against the real service, in e2e/.
  test: { include: ["src/**/*.test.ts"] },
});
