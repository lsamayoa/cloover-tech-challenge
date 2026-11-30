import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("migrations keep existing rows, match entity metadata, allow Keycloak-only Users, and roll back", async () => {
  const directory = await mkdtemp(join(tmpdir(), "greenquote-migrations-"));
  process.env.DATABASE_URL = join(directory, "test.sqlite");
  process.env.LOG_LEVEL = "silent";
  const { getOrm } = await import("@/server/composition-root");
  const orm = await getOrm();
  const db = orm.em.getConnection();
  const count = async (table: string) => (await db.execute<{ n: number }[]>(`select count(*) as n from "${table}"`))[0].n;
  try {
    await orm.migrator.up({ to: "Migration202611300001" });
    await db.execute(`insert into "user_account" values ('u1', 'Alex', 'alex@example.com', 'hash', 'user', '2026-11-30T00:00:00.000Z')`);
    await db.execute(`insert into "session" values ('s1', 'u1', 'token', '2026-12-07T00:00:00.000Z', '2026-11-30T00:00:00.000Z')`);
    await db.execute(`insert into "quote" values ('q1', 'u1', 'Alex', 'alex@example.com', 'Berlin', 400, 600, 0, 720000, 720000, 'A', '[]', '2026-11-30T00:00:00.000Z')`);

    await orm.migrator.up();
    assert.deepEqual([await count("user_account"), await count("session"), await count("quote")], [1, 1, 1]);
    assert.equal(await orm.schema.getUpdateSchemaSQL(), "", "entity metadata and migrated schema have drifted");
    await assert.rejects(db.execute(`update "user_account" set "role" = 'root' where "id" = 'u1'`), /CHECK constraint failed/);
    await assert.rejects(db.execute(`update "quote" set "risk_band" = 'Z' where "id" = 'q1'`), /CHECK constraint failed/);
    await db.execute(`insert into "user_account" ("id", "full_name", "email", "role", "created_at", "keycloak_subject") values ('u2', 'Kim', 'kim@example.com', 'user', '2026-11-30T00:00:00.000Z', 'kc-1')`);
    await assert.rejects(db.execute(`insert into "user_account" ("id", "full_name", "email", "role", "created_at", "keycloak_subject") values ('u3', 'Kai', 'kai@example.com', 'user', '2026-11-30T00:00:00.000Z', 'kc-1')`), /UNIQUE constraint failed/);
    await assert.rejects(orm.migrator.down(), /NOT NULL constraint failed/, "rolling back must not silently drop Keycloak-only Users");
    assert.equal(await count("user_account"), 2);
    await db.execute(`delete from "user_account" where "id" = 'u2'`);

    await orm.migrator.down();
    assert.deepEqual([await count("user_account"), await count("session"), await count("quote")], [1, 1, 1]);
    await orm.migrator.up();
    assert.deepEqual((await db.execute<{ foreign_keys: number }[]>("pragma foreign_keys"))[0], { foreign_keys: 1 });
  } finally {
    await orm.close();
    await rm(directory, { recursive: true, force: true });
  }
});
