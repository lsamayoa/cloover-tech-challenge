import assert from "node:assert/strict";
import { test } from "node:test";
import { openTestDatabase } from "./harness";

/**
 * Migrations run in order against one database, so this is one test with named steps: each step reports on its
 * own, and a failed step stops the ones after it, which depend on its state.
 */
test("migrations", async (t) => {
  const { orm, close } = await openTestDatabase("migrations", { migrate: false });
  const db = orm.em.getConnection();
  const count = async (table: string) => (await db.execute<{ n: number }[]>(`select count(*) as n from "${table}"`))[0].n;
  const rowCounts = async () => [await count("user_account"), await count("session"), await count("quote")];
  t.after(close);

  await t.test("the first migration creates tables that accept rows", async () => {
    await orm.migrator.up({ to: "Migration202611300001" });
    await db.execute(`insert into "user_account" values ('u1', 'Alex', 'alex@example.com', 'hash', 'user', '2026-11-30T00:00:00.000Z')`);
    await db.execute(`insert into "session" values ('s1', 'u1', 'token', '2026-12-07T00:00:00.000Z', '2026-11-30T00:00:00.000Z')`);
    await db.execute(`insert into "quote" values ('q1', 'u1', 'Alex', 'alex@example.com', 'Berlin', 400, 600, 0, 720000, 720000, 'A', '[]', '2026-11-30T00:00:00.000Z')`);
    assert.deepEqual(await rowCounts(), [1, 1, 1]);
  });

  await t.test("later migrations keep existing rows", async () => {
    await orm.migrator.up();
    assert.deepEqual(await rowCounts(), [1, 1, 1]);
  });

  await t.test("the migrated schema matches the entity metadata", async () => {
    assert.equal(await orm.schema.getUpdateSchemaSQL(), "", "entity metadata and migrated schema have drifted");
  });

  await t.test("check constraints guard role and risk band", async () => {
    await assert.rejects(db.execute(`update "user_account" set "role" = 'root' where "id" = 'u1'`), /CHECK constraint failed/);
    await assert.rejects(db.execute(`update "quote" set "risk_band" = 'Z' where "id" = 'q1'`), /CHECK constraint failed/);
  });

  await t.test("Keycloak-only Users need no password, and subjects are unique", async () => {
    const insert = (id: string, email: string) => db.execute(
      `insert into "user_account" ("id", "full_name", "email", "role", "created_at", "keycloak_subject") values (?, 'Kim', ?, 'user', '2026-11-30T00:00:00.000Z', 'kc-1')`, [id, email]);
    await insert("u2", "kim@example.com");
    await assert.rejects(insert("u3", "kai@example.com"), /UNIQUE constraint failed/);
  });

  await t.test("rollback refuses to drop a Keycloak-only User silently", async () => {
    await assert.rejects(orm.migrator.down(), /NOT NULL constraint failed/);
    assert.equal(await count("user_account"), 2);
  });

  await t.test("without such Users, rollback and re-apply keep every row", async () => {
    await db.execute(`delete from "user_account" where "id" = 'u2'`);
    await orm.migrator.down();
    assert.deepEqual(await rowCounts(), [1, 1, 1]);
    await orm.migrator.up();
    assert.deepEqual(await rowCounts(), [1, 1, 1]);
    assert.deepEqual((await db.execute<{ foreign_keys: number }[]>("pragma foreign_keys"))[0], { foreign_keys: 1 });
  });
});
