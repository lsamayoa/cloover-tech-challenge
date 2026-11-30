import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { StoredUser } from "@/domain/auth/model";
import type { Quote } from "@/domain/quote/model";

test("MikroORM repositories map rows, enforce unique emails, page newest first, and cascade deletes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "greenquote-repositories-"));
  process.env.DATABASE_URL = join(directory, "test.sqlite");
  process.env.LOG_LEVEL = "silent";
  const { getOrm } = await import("@/server/composition-root");
  const { MikroUserRepository, MikroSessionRepository } = await import("@/domain/auth/repositories");
  const { MikroQuoteRepository } = await import("@/domain/quote/repositories");
  const { EmailAlreadyRegisteredError } = await import("@/domain/auth/model");
  const { calculateQuote } = await import("@/domain/quote/pricing");
  const orm = await getOrm();
  await orm.migrator.up();
  const fresh = () => {
    const em = orm.em.fork();
    return { em, users: new MikroUserRepository(em), sessions: new MikroSessionRepository(em), quotes: new MikroQuoteRepository(em) };
  };
  const user = (id: string, fullName: string, email: string, extra: Partial<StoredUser> = {}): StoredUser => ({
    id, fullName, email, role: "user", passwordHash: `hash-${id}`, keycloakSubject: null, createdAt: new Date("2026-11-30T00:00:00.000Z"), ...extra,
  });
  const quote = (id: string, ownerId: string, createdAt: string, contactName = "Contact"): Quote => {
    const inputs = { monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 120000 };
    const { offers, ...result } = calculateQuote(inputs);
    return { id, ownerId, contact: { fullName: contactName, email: "contact@example.com", address: "Berlin" }, inputs, ...result, offers, createdAt: new Date(createdAt) };
  };

  try {
    // Users: credentials load only through findStoredByEmail, and the unique index rejects duplicates.
    const setup = fresh();
    await setup.users.create(user("u-alex", "Alex Rivera", "alex@example.com"));
    await setup.users.create(user("u-jordan", "Jordan Lee", "jordan@example.com"));
    await setup.users.create(user("u-kim", "KIM Keycloak", "kim@corp.example", { passwordHash: null, keycloakSubject: "kc-kim" }));
    await assert.rejects(fresh().users.create(user("u-dupe", "Dupe", "alex@example.com")), EmailAlreadyRegisteredError);

    const reader = fresh();
    assert.deepEqual(Object.keys((await reader.users.findById("u-alex"))!).sort(), ["createdAt", "email", "fullName", "id", "role"]);
    assert.equal((await reader.users.findStoredByEmail("alex@example.com"))?.passwordHash, "hash-u-alex");
    assert.equal((await reader.users.findStoredByEmail("kim@corp.example"))?.passwordHash, null);
    assert.equal((await reader.users.findStoredByEmail("ALEX@example.com")), null, "lookups expect a normalized email");
    assert.equal((await reader.users.findByKeycloakSubject("kc-kim"))?.id, "u-kim");
    assert.equal(await reader.users.findByKeycloakSubject("kc-nobody"), null);
    assert.equal(await reader.users.findById("missing"), null);

    // A rejected profile update leaves the row untouched and the EntityManager usable.
    const updater = fresh();
    await assert.rejects(updater.users.updateProfile("u-jordan", { fullName: "Jordan X", email: "alex@example.com", role: "admin" }), EmailAlreadyRegisteredError);
    assert.deepEqual(await fresh().users.findById("u-jordan").then(found => ({ fullName: found?.fullName, email: found?.email, role: found?.role })), { fullName: "Jordan Lee", email: "jordan@example.com", role: "user" });
    const renamed = await updater.users.updateProfile("u-jordan", { fullName: "Jordan Lee-Smith", email: "jordan@example.com", role: "admin" });
    assert.equal(renamed.role, "admin");
    assert.equal((await fresh().users.findById("u-jordan"))?.fullName, "Jordan Lee-Smith");
    await updater.users.linkKeycloakSubject("u-jordan", "kc-jordan");
    assert.equal((await fresh().users.findByKeycloakSubject("kc-jordan"))?.id, "u-jordan");

    // Sessions: lazy ID token comes back only on delete; expired sweeps are per User and inclusive.
    const now = new Date("2026-12-01T12:00:00.000Z");
    const session = (id: string, userId: string, expiresAt: string, idToken: string | null = null) => ({ id, userId, tokenHash: `hash-${id}`, idToken, expiresAt: new Date(expiresAt), createdAt: now });
    const sessions = fresh().sessions;
    await sessions.save(session("s-live", "u-alex", "2026-12-08T12:00:00.000Z", "id-token-alex"));
    await sessions.save(session("s-edge", "u-alex", "2026-12-01T12:00:00.000Z"));
    await sessions.save(session("s-old", "u-alex", "2026-11-01T00:00:00.000Z"));
    await sessions.save(session("s-other", "u-jordan", "2026-11-01T00:00:00.000Z"));
    assert.deepEqual(await fresh().sessions.findByHash("hash-s-live"), { id: "s-live", userId: "u-alex", tokenHash: "hash-s-live", expiresAt: new Date("2026-12-08T12:00:00.000Z"), createdAt: now });
    assert.equal(await fresh().sessions.deleteExpiredForUser("u-alex", now), 2);
    assert.equal(await fresh().sessions.findByHash("hash-s-edge"), null);
    assert.ok(await fresh().sessions.findByHash("hash-s-other"), "another User's expired session is left alone");
    assert.deepEqual(await fresh().sessions.deleteByHash("hash-s-live"), { userId: "u-alex", idToken: "id-token-alex" });
    assert.equal(await fresh().sessions.deleteByHash("hash-s-live"), null);

    // Quotes: a saved snapshot reads back identically; pages are newest first with id as tie-breaker.
    const writer = fresh().quotes;
    const saved = quote("q-01", "u-alex", "2026-11-30T08:00:00.000Z");
    await writer.save(saved);
    await writer.save(quote("q-02", "u-alex", "2026-11-30T09:00:00.000Z"));
    await writer.save(quote("q-03", "u-alex", "2026-11-30T09:00:00.000Z"));
    await writer.save(quote("q-04", "u-jordan", "2026-11-30T10:00:00.000Z", "Alex Contact"));
    await writer.save(quote("q-05", "u-kim", "2026-11-30T11:00:00.000Z"));
    assert.deepEqual(await fresh().quotes.findById("q-01"), saved);
    assert.equal(await fresh().quotes.findById("missing"), null);

    const alexFirst = await fresh().quotes.pageByOwner("u-alex", 1, 2);
    assert.equal(alexFirst.total, 3);
    assert.deepEqual(alexFirst.items.map(item => item.id), ["q-03", "q-02"]);
    assert.deepEqual((await fresh().quotes.pageByOwner("u-alex", 2, 2)).items.map(item => item.id), ["q-01"]);
    assert.deepEqual(await fresh().quotes.pageByOwner("u-nobody", 1, 10), { items: [], total: 0 });

    const everything = await fresh().quotes.pageWithOwners(1, 10);
    assert.equal(everything.total, 5);
    assert.deepEqual(everything.items.map(item => item.quote.id), ["q-05", "q-04", "q-03", "q-02", "q-01"]);
    assert.equal(everything.items[0].owner.email, "kim@corp.example");
    const ownerIds = async (query: string) => (await fresh().quotes.pageWithOwners(1, 10, query)).items.map(item => item.owner.id);
    assert.deepEqual(await ownerIds("kim"), ["u-kim"], "names match case-insensitively");
    assert.deepEqual(await ownerIds("corp.example"), ["u-kim"], "emails match on any substring");
    assert.deepEqual(await ownerIds("alex"), ["u-alex", "u-alex", "u-alex"], "a Contact named Alex does not match");
    assert.deepEqual(await ownerIds("contact"), []);
    assert.deepEqual(await ownerIds("%"), []);
    const filteredPage = await fresh().quotes.pageWithOwners(2, 2, "alex");
    assert.deepEqual({ total: filteredPage.total, ids: filteredPage.items.map(item => item.quote.id) }, { total: 3, ids: ["q-01"] });

    // Deleting a User removes their sessions and quotes through the foreign keys.
    const db = orm.em.getConnection();
    await db.execute(`delete from "user_account" where "id" = 'u-alex'`);
    assert.deepEqual(await fresh().quotes.pageByOwner("u-alex", 1, 10), { items: [], total: 0 });
    assert.equal((await db.execute<{ n: number }[]>(`select count(*) as n from "session" where "user_id" = 'u-alex'`))[0].n, 0);
    assert.equal((await fresh().quotes.pageWithOwners(1, 10)).total, 2);
  } finally {
    await orm.close();
    await rm(directory, { recursive: true, force: true });
  }
});
