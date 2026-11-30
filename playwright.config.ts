import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";
import { E2E_ADMIN, E2E_DATABASE_DIR, E2E_PORT } from "./tests/e2e/settings";

const baseURL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Locally `next dev` compiles each route on first request, so the first visit to a page can be slow. CI runs a build.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: ["**/mobile.e2e.ts", "**/no-javascript.e2e.ts"] },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: "**/mobile.e2e.ts" },
    { name: "no-javascript", use: { ...devices["Desktop Chrome"], javaScriptEnabled: false }, testMatch: "**/no-javascript.e2e.ts" },
  ],
  webServer: {
    command: "node tests/e2e/server.mjs",
    env: {
      E2E_PORT: String(E2E_PORT),
      E2E_DATABASE_DIR: resolve(E2E_DATABASE_DIR),
      ADMIN_EMAIL: E2E_ADMIN.email,
      ADMIN_FULL_NAME: E2E_ADMIN.fullName,
      ADMIN_PASSWORD: E2E_ADMIN.password,
      E2E_PRODUCTION: process.env.CI ? "1" : "",
    },
    url: `${baseURL}/api/health`,
    timeout: 300_000,
    // Always start a fresh server: tests/e2e/server.mjs resets and seeds the database, which reusing a running server would skip.
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
  },
});
