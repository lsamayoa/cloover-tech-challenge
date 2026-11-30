// Shared by playwright.config.ts (which hands them to tests/e2e/server.mjs) and the specs. These are throwaway test
// values for a disposable database under data/e2e, which Git ignores.
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3100);
export const E2E_DATABASE_DIR = "data/e2e";
export const E2E_ADMIN = { fullName: "E2E Admin", email: "e2e-admin@example.com", password: "e2e-admin-only-password" };
export const E2E_PASSWORD = "e2e-user-only-password";
