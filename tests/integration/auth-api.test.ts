import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { apiResponseSchemas } from "@/server/api-contract";
import { PASSWORD, cookiePair, request, startTestApp, uniqueEmail, type TestApp } from "./harness";

let app: TestApp;
before(async () => { app = await startTestApp("auth-api"); });
after(() => app.close());

const errorOf = async (response: Response) => apiResponseSchemas.error.parse(await response.json()).error;

describe("registration", () => {
  test("creates a User with a normalized email and returns it without credentials", async () => {
    const email = uniqueEmail("Alex");
    const response = await app.routes.register(request("/api/auth/register", { body: { fullName: "Alex Rivera", email: `  ${email.toUpperCase()} `, password: PASSWORD } }));
    assert.equal(response.status, 201);
    const { user } = apiResponseSchemas.user.parse(await response.json());
    assert.deepEqual({ fullName: user.fullName, email: user.email, role: user.role }, { fullName: "Alex Rivera", email, role: "user" });
  });

  test("reports every invalid field at once", async () => {
    const response = await app.routes.register(request("/api/auth/register", { body: { fullName: "", email: "bad", password: "short" } }));
    assert.equal(response.status, 422);
    assert.deepEqual(Object.keys((await errorOf(response)).fieldErrors ?? {}).sort(), ["email", "fullName", "password"]);
  });

  test("refuses an email that is already registered, whatever its case", async () => {
    const email = uniqueEmail("Taken");
    await app.register("First", email);
    const response = await app.routes.register(request("/api/auth/register", { body: { fullName: "Second", email: email.toUpperCase(), password: PASSWORD } }));
    assert.equal(response.status, 422);
    assert.equal((await errorOf(response)).fieldErrors?.email, "An account with this email already exists.");
  });

  test("the unique index, not a pre-check, decides concurrent sign-ups", async () => {
    const body = { fullName: "Sam", email: uniqueEmail("Sam"), password: PASSWORD };
    const responses = await Promise.all([1, 2].map(() => app.routes.register(request("/api/auth/register", { body }))));
    assert.deepEqual(responses.map(response => response.status).sort(), [201, 422]);
  });

  test("malformed or empty JSON is a 422 with a request id, never a 500", async () => {
    for (const raw of ["{\"fullName\":", ""]) {
      const response = await app.routes.register(request("/api/auth/register", { raw, contentType: "application/json" }));
      assert.equal(response.status, 422, JSON.stringify(raw));
      assert.match(response.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);
      assert.equal((await errorOf(response)).code, "INVALID_JSON");
    }
  });
});

describe("Admin seeding", () => {
  test("creates the Admin once and leaves an existing account untouched", async () => {
    const email = uniqueEmail("Root");
    const scope = await app.createScope("test-admin-seed");
    assert.deepEqual(await scope.auth.ensureAdmin({ fullName: "Root Admin", email: email.toUpperCase(), password: PASSWORD }), { created: true });
    assert.deepEqual(await scope.auth.ensureAdmin({ fullName: "Other Name", email, password: "another-long-password" }), { created: false });
    const cookie = await app.signIn(email);
    const { user } = apiResponseSchemas.user.parse(await (await app.routes.me(request("/api/auth/me", { cookie }))).json());
    assert.deepEqual({ fullName: user.fullName, role: user.role }, { fullName: "Root Admin", role: "admin" }, "the second seed changed nothing");
  });
});

describe("login", () => {
  test("sets an HttpOnly, SameSite=Lax session cookie and stores only the token's hash", async () => {
    const email = uniqueEmail("Login");
    await app.register("Login Tester", email);
    const response = await app.routes.login(request("/api/auth/login", { body: { email, password: PASSWORD } }));
    assert.equal(response.status, 200);
    apiResponseSchemas.user.parse(await response.json());
    assert.match(response.headers.get("set-cookie") ?? "", /^gq_session=[A-Za-z0-9_-]{43}; HttpOnly; SameSite=Lax; Path=\/; Max-Age=604800$/);
    const token = cookiePair(response, "gq_session")!.slice("gq_session=".length);
    const { SessionSchema } = await import("@/domain/auth/entities");
    const sha256 = createHash("sha256").update(token).digest("hex");
    assert.equal(await app.orm.em.fork().count(SessionSchema.class, { tokenHash: token }), 0, "the raw token is never stored");
    assert.equal(await app.orm.em.fork().count(SessionSchema.class, { tokenHash: sha256 }), 1, "its SHA-256 is");
  });

  test("the cookie is Secure when the request arrived over HTTPS", async () => {
    const email = uniqueEmail("Https");
    await app.register("Https Tester", email);
    const response = await app.routes.login(request("/api/auth/login", { base: "https://greenquote.example", body: { email, password: PASSWORD } }));
    assert.ok(response.headers.get("set-cookie")!.endsWith("; Secure"));
  });

  test("an unknown email, a wrong password, and malformed credentials get the same answer", async () => {
    const email = uniqueEmail("Generic");
    await app.register("Generic Tester", email);
    for (const body of [{ email: uniqueEmail("Nobody"), password: PASSWORD }, { email, password: "wrong-password" }, { email }]) {
      const response = await app.routes.login(request("/api/auth/login", { body }));
      assert.equal(response.status, 401, JSON.stringify(body));
      assert.deepEqual(await errorOf(response), { code: "INVALID_CREDENTIALS", message: "Invalid email or password." });
      assert.equal(response.headers.get("set-cookie"), null);
    }
  });
});

describe("sessions", () => {
  test("/api/auth/me returns the signed-in User and 401 without a session", async () => {
    const user = await app.newUser("Me");
    const response = await app.routes.me(request("/api/auth/me", { cookie: user.cookie }));
    assert.equal(apiResponseSchemas.user.parse(await response.json()).user.email, user.email);
    assert.equal((await app.routes.me(request("/api/auth/me"))).status, 401);
  });

  test("logout revokes the session and clears the cookie", async () => {
    const user = await app.newUser("Logout");
    const response = await app.routes.logout(request("/api/auth/logout", { method: "POST", cookie: user.cookie }));
    apiResponseSchemas.ok.parse(await response.json());
    assert.ok(response.headers.get("set-cookie")!.includes("Max-Age=0"));
    assert.equal((await app.routes.me(request("/api/auth/me", { cookie: user.cookie }))).status, 401);
  });

  test("logout without a session still clears the cookie", async () => {
    const response = await app.routes.logout(request("/api/auth/logout", { method: "POST" }));
    assert.equal(response.status, 200);
    assert.ok(response.headers.get("set-cookie")!.includes("Max-Age=0"));
  });

  test("an expired session is refused and only that session is deleted", async () => {
    const { SessionSchema } = await import("@/domain/auth/entities");
    const expiring = await app.newUser("Expired");
    const other = await app.newUser("Live");
    const sessions = () => app.orm.em.fork().count(SessionSchema.class, {});
    const before = await sessions();
    await app.orm.em.fork().nativeUpdate(SessionSchema.class, { user: expiring.id }, { expiresAt: new Date(Date.now() - 1000) });

    const response = await app.routes.me(request("/api/auth/me", { cookie: expiring.cookie }));
    assert.equal(response.status, 401);
    assert.deepEqual(await errorOf(response), { code: "UNAUTHENTICATED", message: "Sign in to continue." });
    assert.equal(await sessions(), before - 1);
    assert.equal((await app.routes.me(request("/api/auth/me", { cookie: other.cookie }))).status, 200);
  });
});
