import type { NextConfig } from "next";

// The dashboard is a fully static site: no server is needed to host it.
// Market data comes from the Spring Boot gateway (see src/lib/feed/gateway.ts).
const config: NextConfig = {
  output: "export",
  reactStrictMode: true,
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
  assetPrefix: process.env.ASSET_PREFIX || undefined,
};

export default config;
