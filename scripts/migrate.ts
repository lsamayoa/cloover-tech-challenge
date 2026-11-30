import { getOrm } from "../src/server/composition-root";
import { serverLogger } from "../src/infrastructure/logging/server-logger";

async function main(): Promise<void> {
  const logger = serverLogger();
  try {
    const orm = await getOrm();
    const applied = await orm.migrator.up();
    logger.info("migration.completed", { code: String(applied.length) });
    await orm.close();
  } catch (cause) {
    logger.error("migration.failed", { code: "MIGRATION_FAILED" }, cause instanceof Error ? cause : undefined);
    process.exitCode = 1;
  }
}

void main();
