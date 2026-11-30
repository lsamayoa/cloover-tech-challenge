import type { MikroORM } from "@mikro-orm/sqlite";
import { getOrm } from "../src/server/composition-root";
import { serverLogger } from "../src/infrastructure/logging/server-logger";

async function main(): Promise<void> {
  const logger = serverLogger();
  let orm: MikroORM | undefined;
  try {
    orm = await getOrm();
    const applied = await orm.migrator.up();
    logger.info("migration.completed", { code: String(applied.length) });
  } catch (cause) {
    logger.error("migration.failed", { code: "MIGRATION_FAILED" }, cause instanceof Error ? cause : undefined);
    process.exitCode = 1;
  } finally {
    await orm?.close();
  }
}

void main();
