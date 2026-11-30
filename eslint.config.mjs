import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const domainStaysInward = {
  group: ["@/app/*", "@/server/*", "@/ui/*", "@/infrastructure/*", "**/app/**", "**/server/**", "**/ui/**", "**/infrastructure/**"],
  message: "Domain code depends only on src/domain/ and libraries; outer layers depend on it.",
};

/** Adapters that live beside their domain: MikroORM persistence and the Keycloak OIDC client. */
const domainAdapters = ["src/domain/*/entities.ts", "src/domain/*/repositories.ts", "src/domain/auth/keycloak-identity-provider.ts"];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/domain/**/*.{ts,tsx}"],
    ignores: domainAdapters,
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["@mikro-orm/*"], message: "Only a domain's entities.ts and repositories.ts may import MikroORM." },
          { group: ["openid-client"], message: "Only src/domain/auth/keycloak-identity-provider.ts may import openid-client." },
          { group: ["next", "next/*", "react", "react-dom"], message: "Domain code stays free of Next.js and React." },
          {
            group: ["./entities", "./repositories", "./keycloak-identity-provider", "@/domain/*/entities", "@/domain/*/repositories", "@/domain/*/keycloak-identity-provider"],
            message: "Domain rules depend on ports and repository interfaces, not their adapters.",
          },
          domainStaysInward,
        ],
      }],
    },
  },
  {
    files: domainAdapters,
    rules: { "no-restricted-imports": ["error", { patterns: [domainStaysInward] }] },
  },
  globalIgnores([".next/**", "out/**", "coverage/**", "next-env.d.ts", "test-results/**", "playwright-report/**", "blob-report/**"]),
]);
