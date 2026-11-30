// Starts GreenQuote for Playwright against a disposable SQLite database: migrate, seed the Admin, then `next dev`,
// or with E2E_PRODUCTION=1 (set in CI) `next build` and `next start`, so the suite also catches build-only failures.
// playwright.config.ts passes E2E_PORT, E2E_DATABASE_DIR, and the ADMIN_* values from tests/e2e/settings.ts.
// Keycloak is switched off so the suite never depends on a running identity provider.
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { join } from "node:path";

const { E2E_PORT, E2E_DATABASE_DIR } = process.env;
if (!E2E_PORT || !E2E_DATABASE_DIR || !process.env.ADMIN_EMAIL) throw new Error("Start this through `npm run test:e2e`.");

const env = {
  ...process.env,
  DATABASE_URL: join(E2E_DATABASE_DIR, "greenquote.sqlite"),
  LOG_LEVEL: process.env.LOG_LEVEL ?? "warn",
  // Empty values win over any .env.local, and the app treats them as "not configured".
  KEYCLOAK_ISSUER: "",
  KEYCLOAK_CLIENT_ID: "",
  KEYCLOAK_CLIENT_SECRET: "",
  NEXT_TELEMETRY_DISABLED: "1",
};

const run = (args) => new Promise((done, fail) => {
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });
  child.on("exit", code => code === 0 ? done() : fail(new Error(`node ${args.join(" ")} exited with ${code}`)));
});
const script = (path) => run(["--conditions=react-server", "--import", "tsx", path]);

await rm(E2E_DATABASE_DIR, { recursive: true, force: true });
await script("scripts/migrate.ts");
await script("scripts/seed-admin.ts");

const nextBin = "node_modules/next/dist/bin/next";
const production = process.env.E2E_PRODUCTION === "1";
if (production) {
  await run([nextBin, "build"]);
  await run(["scripts/verify-production-bundle.mjs"]);
}
const next = spawn(process.execPath, [nextBin, production ? "start" : "dev", "--port", E2E_PORT], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => next.kill(signal));
next.on("exit", code => process.exit(code ?? 0));
