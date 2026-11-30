import type { NextConfig } from "next";

/**
 * Where forms may post or redirect. Sign out through Keycloak ends with a redirect to its logout page, so its origin
 * is allowed when configured. Script and style sources stay open: Next.js and the Scalar reference use inline code,
 * and a nonce-based script policy is the next step.
 */
const formTargets = ["'self'", process.env.KEYCLOAK_ISSUER ? new URL(process.env.KEYCLOAK_ISSUER).origin : ""].filter(Boolean).join(" ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action ${formTargets}` },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Browsers ignore HSTS over plain HTTP, so local development is unaffected.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  poweredByHeader: false,
  // A self-contained server bundle for the Docker image.
  output: "standalone",
  // These package test fixtures are caught by output tracing but are never needed by the server.
  outputFileTracingExcludes: {
    "**": [
      "./tests/**/*",
      "./node_modules/thread-stream/test/**/*",
      "./node_modules/sonic-boom/test/**/*",
      "./node_modules/sonic-boom/types/tests/**/*",
    ],
  },
  // Enables `forbidden()`, so a signed-in non-Admin gets a real 403 from Admin pages rather than a 200.
  experimental: { authInterrupts: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
