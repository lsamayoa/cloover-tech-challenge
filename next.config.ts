import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  // Enables `forbidden()`, so a signed-in non-Admin gets a real 403 from Admin pages rather than a 200.
  experimental: { authInterrupts: true },
};

export default config;
