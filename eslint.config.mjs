import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const domainStaysInward = {
  group: ["@/app/*", "@/server/*", "@/ui/*", "@/infrastructure/*", "**/app/**", "**/server/**", "**/ui/**", "**/infrastructure/**"],
  message: "Domain code depends only on src/domain/ and libraries; outer layers depend on it.",
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/domain/**/*.{ts,tsx}"],
    ignores: ["src/domain/*/entities.ts", "src/domain/*/repositories.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["@mikro-orm/*"], message: "Only a domain's entities.ts and repositories.ts may import MikroORM." },
          { group: ["next", "next/*", "react", "react-dom"], message: "Domain code stays free of Next.js and React." },
          { group: ["./entities", "./repositories", "@/domain/*/entities", "@/domain/*/repositories"], message: "Domain rules depend on repository interfaces, not persistence adapters." },
          domainStaysInward,
        ],
      }],
    },
  },
  {
    files: ["src/domain/*/entities.ts", "src/domain/*/repositories.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [domainStaysInward] }] },
  },
  globalIgnores([".next/**", "out/**", "coverage/**", "next-env.d.ts"]),
]);
