import { randomUUID } from "node:crypto";
import type { MikroORM } from "@mikro-orm/sqlite";
import { createScope, getOrm } from "../src/server/composition-root";
import { serverLogger } from "../src/infrastructure/logging/server-logger";

async function main(): Promise<void> {
  const logger = serverLogger();
  let orm: MikroORM | undefined;
  try {
    const { ADMIN_EMAIL, ADMIN_FULL_NAME, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_EMAIL || !ADMIN_FULL_NAME || !ADMIN_PASSWORD || ADMIN_PASSWORD.startsWith("replace-with-")) {
      throw new Error("ADMIN_EMAIL, ADMIN_FULL_NAME, and a unique ADMIN_PASSWORD are required");
    }
    // The same registration rules as self-service sign-up apply: normalized email, 12+ character password.
    orm = await getOrm();
    const scope = await createScope(randomUUID());
    const { created } = await scope.auth.ensureAdmin({ fullName: ADMIN_FULL_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    logger.info(created ? "admin_seed.completed" : "admin_seed.skipped", created ? {} : { code: "ALREADY_EXISTS" });
  } catch (cause) {
    logger.error("admin_seed.failed", { code: "ADMIN_SEED_FAILED" }, cause instanceof Error ? cause : undefined);
    process.exitCode = 1;
  } finally {
    await orm?.close();
  }
}

void main();
