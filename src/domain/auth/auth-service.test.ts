import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { z } from "zod";
import { ApplicationError, TooManyAttemptsError } from "../shared/errors";
import type { AttemptLimiterPort, LogFields, LoggerPort, PasswordHasherPort } from "../shared/ports";
import { AuthService } from "./auth-service";
import type { ExternalIdentity } from "./identity-provider";
import { EmailAlreadyRegisteredError, type NewSession, type ProfileUpdate, type SessionRepository, type StoredUser, type UserRepository, withoutCredentials } from "./model";
import { AuthDomainService } from "./service";

const DAY_MS = 24 * 60 * 60 * 1000;
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

class MemoryUsers implements UserRepository {
  readonly rows = new Map<string, StoredUser>();
  updates: ProfileUpdate[] = [];
  /** Simulates another request inserting the same email between lookup and insert. */
  failNextCreate = false;

  async findById(id: string) { const row = this.rows.get(id); return row ? withoutCredentials(row) : null; }
  async findStoredByEmail(email: string) { return [...this.rows.values()].find(row => row.email === email) ?? null; }
  async findByKeycloakSubject(subject: string) {
    const row = [...this.rows.values()].find(user => user.keycloakSubject === subject);
    return row ? withoutCredentials(row) : null;
  }
  async create(user: StoredUser) {
    if (this.failNextCreate || [...this.rows.values()].some(row => row.email === user.email)) {
      this.failNextCreate = false;
      throw new EmailAlreadyRegisteredError();
    }
    this.rows.set(user.id, { ...user });
  }
  async linkKeycloakSubject(userId: string, subject: string) { this.rows.get(userId)!.keycloakSubject = subject; }
  async updateProfile(userId: string, profile: ProfileUpdate) {
    this.updates.push(profile);
    if ([...this.rows.values()].some(row => row.id !== userId && row.email === profile.email)) throw new EmailAlreadyRegisteredError();
    const row = this.rows.get(userId)!;
    Object.assign(row, profile);
    return withoutCredentials(row);
  }
}

class MemorySessions implements SessionRepository {
  readonly rows: NewSession[] = [];
  expiredSweeps: { userId: string; now: Date }[] = [];

  async findByHash(hash: string) {
    const row = this.rows.find(session => session.tokenHash === hash);
    return row ? { id: row.id, userId: row.userId, tokenHash: row.tokenHash, expiresAt: row.expiresAt, createdAt: row.createdAt } : null;
  }
  async save(session: NewSession) { this.rows.push(session); }
  async deleteByHash(hash: string) {
    const index = this.rows.findIndex(session => session.tokenHash === hash);
    if (index < 0) return null;
    const [row] = this.rows.splice(index, 1);
    return { userId: row.userId, idToken: row.idToken };
  }
  async deleteExpiredForUser(userId: string, now: Date) {
    this.expiredSweeps.push({ userId, now });
    const before = this.rows.length;
    for (let index = this.rows.length - 1; index >= 0; index--) {
      if (this.rows[index].userId === userId && this.rows[index].expiresAt <= now) this.rows.splice(index, 1);
    }
    return before - this.rows.length;
  }
}

/** Reversible stand-in for Argon2 that records how often it ran. */
const fakeHasher = () => {
  const calls = { hash: 0, verify: 0, verifyWithoutHash: 0 };
  const hasher: PasswordHasherPort = {
    async hash(password) { calls.hash++; return `hashed:${password}`; },
    async verify(hash, password) { calls.verify++; return hash === `hashed:${password}`; },
    async verifyWithoutHash() { calls.verifyWithoutHash++; return false; },
  };
  return { hasher, calls };
};

/** Records failures per key and blocks a key after `max` of them, like the in-memory adapter. */
const fakeLimiter = (max = 3) => {
  const failures = new Map<string, number>();
  const limiter: AttemptLimiterPort = {
    retryAfterSeconds: key => (failures.get(key) ?? 0) >= max ? 900 : 0,
    recordFailure: key => { failures.set(key, (failures.get(key) ?? 0) + 1); },
    reset: key => { failures.delete(key); },
  };
  return { limiter, failures };
};

const recordingLogger = () => {
  const entries: { level: string; event: string; fields?: LogFields }[] = [];
  const logger: LoggerPort = {
    info: (event, fields) => entries.push({ level: "info", event, fields }),
    warn: (event, fields) => entries.push({ level: "warn", event, fields }),
    error: (event, fields) => entries.push({ level: "error", event, fields }),
  };
  return { logger, entries };
};

function setup() {
  const users = new MemoryUsers();
  const sessions = new MemorySessions();
  const { hasher, calls } = fakeHasher();
  const { logger, entries } = recordingLogger();
  const clock = { current: new Date("2026-12-01T10:00:00.000Z"), now() { return this.current; } };
  const { limiter, failures } = fakeLimiter();
  const auth = new AuthService(users, sessions, new AuthDomainService(), hasher, limiter, clock, logger);
  return { auth, users, sessions, calls, clock, entries, failures };
}

const registration = (email = "alex@example.com") => ({ fullName: "Alex Rivera", email, password: "a-long-test-password" });
const identity = (overrides: Partial<ExternalIdentity> = {}): ExternalIdentity => ({
  subject: "kc-1", email: "kim@example.com", emailVerified: true, fullName: "Kim", roles: [], idToken: "id-token", ...overrides,
});
const rejectsWith = (status: number, code: string) => (error: unknown) => {
  assert.ok(error instanceof ApplicationError, `expected ApplicationError, got ${error}`);
  assert.equal(error.status, status);
  assert.equal(error.code, code);
  return true;
};

test("register stores a hashed password and returns an account without credentials", async () => {
  const { auth, users, clock, entries } = setup();
  const user = await auth.register(registration(" ALEX@example.com "));
  assert.deepEqual(Object.keys(user).sort(), ["createdAt", "email", "fullName", "id", "role"]);
  assert.equal(user.email, "alex@example.com");
  assert.equal(user.role, "user");
  assert.equal(user.createdAt, clock.current);
  const stored = users.rows.get(user.id)!;
  assert.equal(stored.passwordHash, "hashed:a-long-test-password");
  assert.equal(stored.keycloakSubject, null);
  assert.deepEqual(entries, [{ level: "info", event: "auth.registered", fields: { userId: user.id } }]);
});

test("register reports a taken email as a field error and lets invalid input throw ZodError", async () => {
  const { auth } = setup();
  await auth.register(registration());
  await assert.rejects(auth.register(registration("Alex@Example.com")), (error: unknown) => {
    rejectsWith(422, "VALIDATION_ERROR")(error);
    assert.deepEqual((error as ApplicationError).fieldErrors, { email: "An account with this email already exists." });
    return true;
  });
  await assert.rejects(auth.register({ fullName: "", email: "x", password: "short" }), z.ZodError);
});

test("ensureAdmin creates an Admin once and is safe to repeat", async () => {
  const { auth, users, entries } = setup();
  assert.deepEqual(await auth.ensureAdmin(registration("admin@example.com")), { created: true });
  assert.deepEqual(await auth.ensureAdmin(registration("admin@example.com")), { created: false });
  assert.equal(users.rows.size, 1);
  assert.equal([...users.rows.values()][0].role, "admin");
  assert.deepEqual(entries.map(entry => entry.event), ["auth.admin_created", "auth.admin_exists"]);
  await assert.rejects(auth.ensureAdmin({ ...registration("admin2@example.com"), password: "short" }), z.ZodError);
});

test("login starts a seven-day session stored only as a token hash", async () => {
  const { auth, sessions, clock } = setup();
  const registered = await auth.register(registration());
  const { user, token } = await auth.login({ email: " ALEX@example.com", password: "a-long-test-password" });
  assert.equal(user.id, registered.id);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/, "32 random bytes, base64url");
  assert.equal(sessions.rows.length, 1);
  assert.equal(sessions.rows[0].tokenHash, sha256(token));
  assert.notEqual(sessions.rows[0].tokenHash, token);
  assert.equal(sessions.rows[0].idToken, null);
  assert.equal(sessions.rows[0].expiresAt.getTime(), clock.current.getTime() + 7 * DAY_MS);
  assert.deepEqual(sessions.expiredSweeps, [{ userId: user.id, now: clock.current }], "expired sessions are swept at sign-in");
  const second = await auth.login(registration());
  assert.notEqual(second.token, token, "each sign-in gets its own token");
});

test("login gives one generic answer for every failure", async () => {
  const { auth, users, calls, entries } = setup();
  await auth.register(registration());
  users.rows.set("kc-only", { id: "kc-only", fullName: "Kim", email: "kim@example.com", role: "user", createdAt: new Date(), passwordHash: null, keycloakSubject: "kc-1" });
  calls.verify = 0;
  calls.verifyWithoutHash = 0;
  for (const attempt of [
    { email: "alex@example.com", password: "wrong-password" },
    { email: "nobody@example.com", password: "a-long-test-password" },
    { email: "kim@example.com", password: "anything-at-all" },
    { email: "not-an-email", password: "a-long-test-password" },
    {},
  ]) {
    await assert.rejects(auth.login(attempt), rejectsWith(401, "INVALID_CREDENTIALS"), JSON.stringify(attempt));
  }
  assert.equal(calls.verify, 1, "only a stored password hash is ever verified");
  assert.equal(calls.verifyWithoutHash, 2, "an unknown email and a passwordless User cost one hash check each, like a wrong password");
  assert.equal(entries.filter(entry => entry.event === "auth.login_rejected").length, 5);
  assert.ok(entries.every(entry => !JSON.stringify(entry.fields ?? {}).includes("@")), "log fields carry no email");
});

test("currentUser resolves a live session and rejects missing, unknown, and expired ones", async () => {
  const { auth, sessions, clock } = setup();
  await auth.register(registration());
  const { user, token } = await auth.login(registration());
  assert.deepEqual(await auth.currentUser(token), user);
  await assert.rejects(auth.currentUser(undefined), rejectsWith(401, "UNAUTHENTICATED"));
  await assert.rejects(auth.currentUser(""), rejectsWith(401, "UNAUTHENTICATED"));
  await assert.rejects(auth.currentUser("unknown-token"), rejectsWith(401, "UNAUTHENTICATED"));

  clock.current = new Date(clock.current.getTime() + 7 * DAY_MS - 1);
  assert.deepEqual(await auth.currentUser(token), user, "still valid one millisecond before expiry");
  clock.current = new Date(clock.current.getTime() + 1);
  await assert.rejects(auth.currentUser(token), rejectsWith(401, "UNAUTHENTICATED"), "expires at exactly seven days");
  assert.equal(sessions.rows.length, 0, "an expired session is deleted when it is presented");
});

test("currentUser rejects a session whose User no longer exists", async () => {
  const { auth, users } = setup();
  const user = await auth.register(registration());
  const { token } = await auth.login(registration());
  users.rows.delete(user.id);
  await assert.rejects(auth.currentUser(token), rejectsWith(401, "UNAUTHENTICATED"));
});

test("logout revokes only the presented session and tolerates unknown tokens", async () => {
  const { auth, sessions, entries } = setup();
  const user = await auth.register(registration());
  const first = await auth.login(registration());
  const second = await auth.login(registration());
  assert.deepEqual(await auth.logout(first.token), { idToken: null });
  await assert.rejects(auth.currentUser(first.token), rejectsWith(401, "UNAUTHENTICATED"));
  assert.equal((await auth.currentUser(second.token)).id, user.id);
  assert.deepEqual(await auth.logout(first.token), { idToken: null });
  assert.deepEqual(await auth.logout(undefined), { idToken: null });
  assert.equal(sessions.rows.length, 1);
  assert.deepEqual(entries.filter(entry => entry.event === "auth.logged_out").map(entry => entry.fields), [{ userId: user.id }, {}, {}]);
});

test("a first Keycloak sign-in creates a passwordless User and keeps the ID token on the session", async () => {
  const { auth, users, sessions, calls } = setup();
  const { user, token } = await auth.signInWithIdentity(identity({ roles: ["greenquote-admin"] }));
  assert.equal(user.role, "admin");
  const stored = users.rows.get(user.id)!;
  assert.equal(stored.passwordHash, null);
  assert.equal(stored.keycloakSubject, "kc-1");
  assert.equal(calls.hash, 0);
  assert.equal(sessions.rows.find(session => session.tokenHash === sha256(token))?.idToken, "id-token");
  assert.deepEqual(await auth.logout(token), { idToken: "id-token" });
});

test("a repeat Keycloak sign-in with an unchanged profile writes nothing", async () => {
  const { auth, users } = setup();
  const first = await auth.signInWithIdentity(identity());
  const again = await auth.signInWithIdentity(identity({ idToken: "id-token-2" }));
  assert.equal(again.user.id, first.user.id);
  assert.equal(users.updates.length, 0);
  assert.equal(users.rows.size, 1);
});

test("Keycloak claims without an email are refused before any lookup", async () => {
  const { auth, users, entries } = setup();
  await assert.rejects(auth.signInWithIdentity(identity({ email: null })), rejectsWith(401, "KEYCLOAK_FAILED"));
  assert.equal(users.rows.size, 0);
  assert.deepEqual(entries.at(-1), { level: "warn", event: "auth.keycloak_rejected", fields: { code: "KEYCLOAK_CLAIMS_INVALID" } });
});

test("a verified email that already belongs to another Keycloak identity is refused", async () => {
  const { auth, users, entries } = setup();
  const original = await auth.signInWithIdentity(identity({ subject: "kc-original" }));
  await assert.rejects(auth.signInWithIdentity(identity({ subject: "kc-impostor" })), rejectsWith(401, "KEYCLOAK_FAILED"));
  assert.equal(users.rows.get(original.user.id)!.keycloakSubject, "kc-original", "the existing link is kept");
  assert.deepEqual(entries.at(-1), { level: "warn", event: "auth.keycloak_rejected", fields: { code: "KEYCLOAK_SUBJECT_CONFLICT", userId: original.user.id } });
});

test("an email registered between lookup and insert surfaces as ACCOUNT_EXISTS", async () => {
  const { auth, users, sessions } = setup();
  users.failNextCreate = true;
  await assert.rejects(auth.signInWithIdentity(identity()), rejectsWith(409, "ACCOUNT_EXISTS"));
  assert.equal(sessions.rows.length, 0);
});

test("a profile sync that hits a taken email keeps the old email and still syncs name and role", async () => {
  const { auth } = setup();
  await auth.register(registration("taken@example.com"));
  await auth.signInWithIdentity(identity());
  const { user } = await auth.signInWithIdentity(identity({ email: "taken@example.com", fullName: "Kim Renamed", roles: ["greenquote-admin"] }));
  assert.deepEqual({ email: user.email, fullName: user.fullName, role: user.role }, { email: "kim@example.com", fullName: "Kim Renamed", role: "admin" });
});

test("repeated failed logins for one email are throttled, and a success clears the count", async () => {
  const { auth, failures, calls } = setup();
  await auth.register(registration());
  const wrong = { email: "ALEX@example.com", password: "wrong-password" };
  for (let attempt = 0; attempt < 2; attempt++) await assert.rejects(auth.login(wrong), rejectsWith(401, "INVALID_CREDENTIALS"));
  await auth.login({ email: "alex@example.com", password: "a-long-test-password" });
  assert.equal(failures.get("login:alex@example.com"), undefined, "a successful login resets the count");

  for (let attempt = 0; attempt < 3; attempt++) await assert.rejects(auth.login(wrong), rejectsWith(401, "INVALID_CREDENTIALS"));
  calls.verify = 0;
  await assert.rejects(auth.login({ email: "alex@example.com", password: "a-long-test-password" }), (error: unknown) =>
    error instanceof TooManyAttemptsError && error.status === 429 && error.retryAfterSeconds === 900);
  assert.equal(calls.verify, 0, "a throttled attempt never checks the password");
  await assert.rejects(auth.login({ email: "nobody@example.com", password: "x" }), rejectsWith(401, "INVALID_CREDENTIALS"), "other emails are unaffected");
});
