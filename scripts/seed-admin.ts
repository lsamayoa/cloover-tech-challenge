import { randomUUID } from "node:crypto";
import { createScope, getOrm } from "../src/server/composition-root";
import { UserSchema } from "../src/infrastructure/persistence/entities";

async function main(): Promise<void> {
  const { ADMIN_EMAIL, ADMIN_FULL_NAME, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_FULL_NAME || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD.startsWith("replace-with-")) {
    throw new Error("ADMIN_EMAIL, ADMIN_FULL_NAME, and a 12+ character ADMIN_PASSWORD are required");
  }

  const scope = await createScope(randomUUID());
  try {
    const email = ADMIN_EMAIL.trim().toLowerCase();
    const existing = await scope.em.findOne(UserSchema.class, { email });
    if (existing) {
      scope.logger.info("admin_seed.skipped", { code: "ALREADY_EXISTS" });
    } else {
      const passwordHash = await scope.passwordHasher.hash(ADMIN_PASSWORD);
      scope.em.create(UserSchema.class, {
        id: randomUUID(),
        fullName: ADMIN_FULL_NAME.trim(),
        email,
        passwordHash,
        role: "admin",
        createdAt: scope.clock.now(),
      });
      await scope.em.flush();
      scope.logger.info("admin_seed.completed");
    }
  } catch (cause) {
    scope.logger.error("admin_seed.failed", { code: "ADMIN_SEED_FAILED" }, cause instanceof Error ? cause : undefined);
    process.exitCode = 1;
  } finally {
    await (await getOrm()).close();
  }
}

void main();
