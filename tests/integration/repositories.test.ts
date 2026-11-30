import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import type { StoredUser } from "@/domain/auth/model";
import type { Quote } from "@/domain/quote/model";
import { calculateQuote } from "@/domain/quote/pricing";
import { openTestDatabase, type TestDatabase } from "./harness";

/** The MikroORM repositories against a migrated SQLite file. Every test creates its own Users. */
let database: TestDatabase;
let repositories: typeof import("@/domain/auth/repositories") & typeof import("@/domain/quote/repositories");
let EmailAlreadyRegisteredError: typeof import("@/domain/auth/model").EmailAlreadyRegisteredError;

before(async () => {
  database = await openTestDatabase("repositories");
  repositories = { ...await import("@/domain/auth/repositories"), ...await import("@/domain/quote/repositories") };
  ({ EmailAlreadyRegisteredError } = await import("@/domain/auth/model"));
});
after(() => database.close());

/** Repositories on a new EntityManager, so every read goes to the database rather than the identity map. */
function fresh() {
  const em = database.orm.em.fork();
  return { users: new repositories.MikroUserRepository(em), sessions: new repositories.MikroSessionRepository(em), quotes: new repositories.MikroQuoteRepository(em) };
}

const tag = () => randomUUID().slice(0, 8);

async function createUser(fullName: string, extra: Partial<StoredUser> = {}): Promise<StoredUser> {
  const id = `u-${tag()}`;
  const user: StoredUser = {
    id, fullName, email: `${id}@example.com`, role: "user", passwordHash: `hash-${id}`, keycloakSubject: null,
    createdAt: new Date("2026-11-30T00:00:00.000Z"), ...extra,
  };
  await fresh().users.create(user);
  return user;
}

async function createQuote(ownerId: string, createdAt: string, contactName = "Contact"): Promise<Quote> {
  const inputs = { monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 120000 };
  const quote: Quote = {
    id: `q-${tag()}`, ownerId, contact: { fullName: contactName, email: "contact@example.com", address: "Berlin" },
    inputs, ...calculateQuote(inputs), createdAt: new Date(createdAt),
  };
  await fresh().quotes.save(quote);
  return quote;
}

describe("MikroUserRepository", () => {
  test("findById returns an account without credentials", async () => {
    const alex = await createUser("Alex Rivera");
    assert.deepEqual(Object.keys((await fresh().users.findById(alex.id))!).sort(), ["createdAt", "email", "fullName", "id", "role"]);
    assert.equal(await fresh().users.findById("missing"), null);
  });

  test("findStoredByEmail loads the password hash, which may be null, and expects a normalized email", async () => {
    const alex = await createUser("Alex Rivera");
    const kim = await createUser("Kim Keycloak", { passwordHash: null, keycloakSubject: `kc-${tag()}` });
    assert.equal((await fresh().users.findStoredByEmail(alex.email))?.passwordHash, alex.passwordHash);
    assert.equal((await fresh().users.findStoredByEmail(kim.email))?.passwordHash, null);
    assert.equal(await fresh().users.findStoredByEmail(alex.email.toUpperCase()), null);
  });

  test("the unique email index rejects a duplicate with a domain error", async () => {
    const alex = await createUser("Alex Rivera");
    await assert.rejects(fresh().users.create({ ...alex, id: `u-${tag()}` }), EmailAlreadyRegisteredError);
  });

  test("finds and links by Keycloak subject", async () => {
    const jordan = await createUser("Jordan Lee");
    const subject = `kc-${tag()}`;
    assert.equal(await fresh().users.findByKeycloakSubject(subject), null);
    await fresh().users.linkKeycloakSubject(jordan.id, subject);
    assert.equal((await fresh().users.findByKeycloakSubject(subject))?.id, jordan.id);
  });

  test("a rejected profile update leaves the row untouched and the EntityManager usable", async () => {
    const alex = await createUser("Alex Rivera");
    const jordan = await createUser("Jordan Lee");
    const updater = fresh();
    await assert.rejects(updater.users.updateProfile(jordan.id, { fullName: "Jordan X", email: alex.email, role: "admin" }), EmailAlreadyRegisteredError);
    const unchanged = await fresh().users.findById(jordan.id);
    assert.deepEqual({ fullName: unchanged?.fullName, email: unchanged?.email, role: unchanged?.role }, { fullName: "Jordan Lee", email: jordan.email, role: "user" });

    const renamed = await updater.users.updateProfile(jordan.id, { fullName: "Jordan Lee-Smith", email: jordan.email, role: "admin" });
    assert.equal(renamed.role, "admin");
    assert.equal((await fresh().users.findById(jordan.id))?.fullName, "Jordan Lee-Smith");
  });
});

describe("MikroSessionRepository", () => {
  const now = new Date("2026-12-01T12:00:00.000Z");
  const session = (userId: string, expiresAt: string, idToken: string | null = null) => {
    const id = `s-${tag()}`;
    return { id, userId, tokenHash: `hash-${id}`, idToken, expiresAt: new Date(expiresAt), createdAt: now };
  };

  test("findByHash returns the session without its lazy ID token", async () => {
    const alex = await createUser("Alex Rivera");
    const live = session(alex.id, "2026-12-08T12:00:00.000Z", "id-token");
    await fresh().sessions.save(live);
    assert.deepEqual(await fresh().sessions.findByHash(live.tokenHash), {
      id: live.id, userId: alex.id, tokenHash: live.tokenHash, expiresAt: live.expiresAt, createdAt: live.createdAt,
    });
  });

  test("deleteByHash returns the owner and ID token once", async () => {
    const alex = await createUser("Alex Rivera");
    const live = session(alex.id, "2026-12-08T12:00:00.000Z", "id-token-alex");
    await fresh().sessions.save(live);
    assert.deepEqual(await fresh().sessions.deleteByHash(live.tokenHash), { userId: alex.id, idToken: "id-token-alex" });
    assert.equal(await fresh().sessions.deleteByHash(live.tokenHash), null);
  });

  test("deleteExpiredForUser sweeps only that User's expired sessions, inclusive of now", async () => {
    const alex = await createUser("Alex Rivera");
    const jordan = await createUser("Jordan Lee");
    const live = session(alex.id, "2026-12-08T12:00:00.000Z");
    const edge = session(alex.id, now.toISOString());
    const old = session(alex.id, "2026-11-01T00:00:00.000Z");
    const others = session(jordan.id, "2026-11-01T00:00:00.000Z");
    for (const item of [live, edge, old, others]) await fresh().sessions.save(item);

    assert.equal(await fresh().sessions.deleteExpiredForUser(alex.id, now), 2);
    assert.equal(await fresh().sessions.findByHash(edge.tokenHash), null);
    assert.ok(await fresh().sessions.findByHash(live.tokenHash));
    assert.ok(await fresh().sessions.findByHash(others.tokenHash), "another User's expired session is left alone");
  });
});

describe("MikroQuoteRepository", () => {
  test("a saved snapshot reads back identically", async () => {
    const alex = await createUser("Alex Rivera");
    const saved = await createQuote(alex.id, "2026-11-30T08:00:00.000Z");
    assert.deepEqual(await fresh().quotes.findById(saved.id), saved);
    assert.equal(await fresh().quotes.findById("missing"), null);
  });

  test("pageByOwner pages newest first with the id as tie-breaker", async () => {
    const alex = await createUser("Alex Rivera");
    const oldest = await createQuote(alex.id, "2026-11-30T08:00:00.000Z");
    const tied = [await createQuote(alex.id, "2026-11-30T09:00:00.000Z"), await createQuote(alex.id, "2026-11-30T09:00:00.000Z")]
      .map(quote => quote.id).sort().reverse();
    const first = await fresh().quotes.pageByOwner(alex.id, 1, 2);
    assert.equal(first.total, 3);
    assert.deepEqual(first.items.map(item => item.id), tied);
    assert.deepEqual((await fresh().quotes.pageByOwner(alex.id, 2, 2)).items.map(item => item.id), [oldest.id]);
    assert.deepEqual(await fresh().quotes.pageByOwner("u-nobody", 1, 10), { items: [], total: 0 });
  });

  test("pageWithOwners returns every quote with its owner, newest first", async () => {
    const owner = await createUser("Newest Owner");
    const newest = await createQuote(owner.id, "2099-01-01T00:00:00.000Z");
    const page = await fresh().quotes.pageWithOwners(1, 10);
    assert.equal(page.items[0].quote.id, newest.id);
    assert.equal(page.items[0].owner.email, owner.email);
    const times = page.items.map(item => item.quote.createdAt.getTime());
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
  });

  test("the owner search matches name or email case-insensitively, never the contact", async () => {
    const unique = tag();
    const owner = await createUser(`Vera ${unique.toUpperCase()}`);
    const other = await createUser("Someone Else");
    await createQuote(owner.id, "2026-11-30T08:00:00.000Z");
    await createQuote(other.id, "2026-11-30T09:00:00.000Z", `Vera ${unique}`);
    const ownerIds = async (query: string) => (await fresh().quotes.pageWithOwners(1, 10, query)).items.map(item => item.owner.id);
    assert.deepEqual(await ownerIds(unique), [owner.id], "the name matches; the other owner's contact does not");
    assert.deepEqual(await ownerIds(owner.email.slice(2, 10)), [owner.id], "any substring of the email matches");
    assert.deepEqual(await ownerIds("%"), [], "% is literal");
  });

  test("a filtered page reports the filtered total", async () => {
    const unique = tag();
    const owner = await createUser(`Paged ${unique}`);
    const [oldest] = [await createQuote(owner.id, "2026-11-30T08:00:00.000Z"), await createQuote(owner.id, "2026-11-30T09:00:00.000Z"), await createQuote(owner.id, "2026-11-30T10:00:00.000Z")];
    const page = await fresh().quotes.pageWithOwners(2, 2, unique);
    assert.deepEqual({ total: page.total, ids: page.items.map(item => item.quote.id) }, { total: 3, ids: [oldest.id] });
  });
});

describe("foreign keys", () => {
  test("deleting a User removes their sessions and quotes", async () => {
    const alex = await createUser("Alex Rivera");
    await fresh().sessions.save({ id: `s-${tag()}`, userId: alex.id, tokenHash: `hash-${tag()}`, idToken: null, expiresAt: new Date("2099-01-01"), createdAt: new Date() });
    await createQuote(alex.id, "2026-11-30T08:00:00.000Z");
    const db = database.orm.em.getConnection();
    await db.execute(`delete from "user_account" where "id" = ?`, [alex.id]);
    assert.deepEqual(await fresh().quotes.pageByOwner(alex.id, 1, 10), { items: [], total: 0 });
    assert.equal((await db.execute<{ n: number }[]>(`select count(*) as n from "session" where "user_id" = ?`, [alex.id]))[0].n, 0);
  });
});
