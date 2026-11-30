import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("account, quote ownership, Admin filter, and session lifecycle", async () => {
  const directory = await mkdtemp(join(tmpdir(), "greenquote-test-"));
  process.env.DATABASE_URL = join(directory, "test.sqlite");
  process.env.LOG_LEVEL = "silent";
  const { getOrm, createScope } = await import("@/server/composition-root");
  const { UserSchema, SessionSchema } = await import("@/domain/auth/entities");
  const { apiResponseSchemas } = await import("@/server/api-contract");
  const health = (await import("@/app/api/health/route")).GET;
  const register = (await import("@/app/api/auth/register/route")).POST;
  const login = (await import("@/app/api/auth/login/route")).POST;
  const me = (await import("@/app/api/auth/me/route")).GET;
  const logout = (await import("@/app/api/auth/logout/route")).POST;
  const quotes = await import("@/app/api/quotes/route");
  const detail = (await import("@/app/api/quotes/[id]/route")).GET;
  const adminQuotes = (await import("@/app/api/admin/quotes/route")).GET;
  const openapi = (await import("@/app/api/openapi/route")).GET;
  const orm = await getOrm();
  await orm.migrator.up();
  const request = (path: string, method = "GET", body?: unknown, cookie?: string) => new Request(`http://localhost:3000${path}`, {
    method, headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const credentials = (fullName: string, email: string) => ({ fullName, email, password: "a-long-test-password" });
  const matches = async (response: Response, schema: { parse(value: unknown): unknown }) => schema.parse(await response.clone().json());
  try {
    await matches(await health(request("/api/health")), apiResponseSchemas.health);
    assert.equal((await openapi(request("/api/openapi"))).status, 200);
    const unauthenticated = await quotes.GET(request("/api/quotes"));
    assert.equal(unauthenticated.status, 401);
    await matches(unauthenticated, apiResponseSchemas.error);
    const registered = await register(request("/api/auth/register", "POST", credentials("Alex Rivera", " ALEX@example.com ")));
    assert.equal(registered.status, 201);
    await matches(registered, apiResponseSchemas.user);
    assert.equal((await register(request("/api/auth/register", "POST", credentials("Alex", "alex@example.com")))).status, 422);
    const racing = await Promise.all([1, 2].map(() => register(request("/api/auth/register", "POST", credentials("Sam", "sam@example.com")))));
    assert.deepEqual(racing.map(response => response.status).sort(), [201, 422], "the unique index, not a pre-check, decides concurrent sign-ups");
    assert.equal((await racing.find(response => response.status === 422)!.json()).error.fieldErrors.email, "An account with this email already exists.");
    const invalidRegistration = await register(request("/api/auth/register", "POST", { fullName: "", email: "bad", password: "short" }));
    assert.equal(invalidRegistration.status, 422);
    await matches(invalidRegistration, apiResponseSchemas.error);
    assert.deepEqual(Object.keys((await invalidRegistration.json()).error.fieldErrors).sort(), ["email", "fullName", "password"]);
    assert.equal((await login(request("/api/auth/login", "POST", { email: "unknown@example.com", password: "wrong" }))).status, 401);
    const signedIn = await login(request("/api/auth/login", "POST", { email: "alex@example.com", password: "a-long-test-password" }));
    assert.equal(signedIn.status, 200);
    await matches(signedIn, apiResponseSchemas.user);
    const cookie = signedIn.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie);
    const currentUser = await me(request("/api/auth/me", "GET", undefined, cookie));
    assert.equal(currentUser.status, 200);
    await matches(currentUser, apiResponseSchemas.user);
    const sessions = await orm.em.fork().find(SessionSchema.class, {});
    assert.equal(sessions.length, 1);
    assert.notEqual(sessions[0].tokenHash, cookie.slice("gq_session=".length));

    const input = { fullName: "Different Contact", email: "contact@example.com", address: "Berlin", monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 };
    const created = await quotes.POST(request("/api/quotes", "POST", input, cookie));
    assert.equal(created.status, 201);
    await matches(created, apiResponseSchemas.quote);
    const saved = (await created.json()).quote;
    assert.equal(saved.contact.fullName, "Different Contact");
    assert.equal(saved.result.principal, 6000);
    assert.deepEqual(saved.offers.map((offer: { monthlyPayment: number }) => offer.monthlyPayment), [118.52, 69.36, 53.59]);
    assert.deepEqual(Object.keys(saved.offers[0]).sort(), ["apr", "monthlyPayment", "principalUsed", "termYears"]);
    assert.equal(saved.offers.length, 3);
    const invalidQuote = await quotes.POST(request("/api/quotes", "POST", { ...input, downPayment: 7200 }, cookie));
    assert.equal(invalidQuote.status, 422);
    await matches(invalidQuote, apiResponseSchemas.error);
    assert.equal((await invalidQuote.json()).error.fieldErrors.downPayment, "Down payment must be less than the system price.");
    const own = await quotes.GET(request("/api/quotes", "GET", undefined, cookie));
    await matches(own, apiResponseSchemas.quotes);
    assert.equal((await own.json()).quotes.length, 1);
    const savedDetail = await detail(request(`/api/quotes/${saved.id}`, "GET", undefined, cookie), { params: Promise.resolve({ id: saved.id }) });
    assert.equal(savedDetail.status, 200);
    await matches(savedDetail, apiResponseSchemas.quote);

    await register(request("/api/auth/register", "POST", credentials("Jordan", "jordan@example.com")));
    const secondLogin = await login(request("/api/auth/login", "POST", { email: "jordan@example.com", password: "a-long-test-password" }));
    const secondCookie = secondLogin.headers.get("set-cookie")?.split(";")[0];
    assert.ok(secondCookie);
    assert.equal((await detail(request(`/api/quotes/${saved.id}`, "GET", undefined, secondCookie), { params: Promise.resolve({ id: saved.id }) })).status, 404);
    assert.equal((await adminQuotes(request("/api/admin/quotes", "GET", undefined, secondCookie))).status, 403);
    assert.equal((await (await quotes.GET(request("/api/quotes", "GET", undefined, secondCookie))).json()).quotes.length, 0);

    const scope = await createScope("test-admin");
    await scope.em.nativeUpdate(UserSchema.class, { email: "jordan@example.com" }, { role: "admin" });
    const adminByOwner = await adminQuotes(request("/api/admin/quotes?q=Alex", "GET", undefined, secondCookie));
    await matches(adminByOwner, apiResponseSchemas.adminQuotes);
    assert.equal((await adminByOwner.json()).quotes.length, 1);
    const adminByContact = await adminQuotes(request("/api/admin/quotes?q=Different", "GET", undefined, secondCookie));
    assert.equal((await adminByContact.json()).quotes.length, 0);

    for (let index = 0; index < 11; index++) {
      assert.equal((await quotes.POST(request("/api/quotes", "POST", input, cookie))).status, 201);
    }
    assert.equal((await quotes.POST(request("/api/quotes", "POST", input, secondCookie))).status, 201);
    const ownFirst = await (await quotes.GET(request("/api/quotes?page=1", "GET", undefined, cookie))).json();
    const ownSecond = await (await quotes.GET(request("/api/quotes?page=2", "GET", undefined, cookie))).json();
    assert.deepEqual(ownFirst.pagination, { page: 1, pageSize: 10, total: 12, totalPages: 2 });
    assert.equal(ownFirst.quotes.length, 10);
    assert.equal(ownSecond.quotes.length, 2);
    assert.equal(new Set([...ownFirst.quotes, ...ownSecond.quotes].map(quote => quote.id)).size, 12);
    assert.equal((await (await quotes.GET(request("/api/quotes?page=3", "GET", undefined, cookie))).json()).quotes.length, 0);
    assert.equal((await quotes.GET(request("/api/quotes?page=0", "GET", undefined, cookie))).status, 422);

    const filteredFirst = await (await adminQuotes(request("/api/admin/quotes?q=alex%40example.com&page=1", "GET", undefined, secondCookie))).json();
    const filteredSecond = await (await adminQuotes(request("/api/admin/quotes?q=Alex&page=2", "GET", undefined, secondCookie))).json();
    assert.deepEqual(filteredFirst.pagination, { page: 1, pageSize: 10, total: 12, totalPages: 2 });
    assert.equal(filteredFirst.quotes.length, 10);
    assert.equal(filteredSecond.quotes.length, 2);
    assert.ok(filteredSecond.quotes.every((quote: { owner: { email: string } }) => quote.owner.email === "alex@example.com"));
    assert.equal((await (await adminQuotes(request("/api/admin/quotes?q=%25", "GET", undefined, secondCookie))).json()).pagination.total, 0);
    assert.equal((await (await adminQuotes(request("/api/admin/quotes?q=_", "GET", undefined, secondCookie))).json()).pagination.total, 0);
    assert.equal((await (await adminQuotes(request("/api/admin/quotes?page=2", "GET", undefined, secondCookie))).json()).pagination.total, 13);
    assert.equal((await adminQuotes(request("/api/admin/quotes?page=oops", "GET", undefined, secondCookie))).status, 422);

    await matches(await logout(request("/api/auth/logout", "POST", undefined, cookie)), apiResponseSchemas.ok);
    assert.equal((await me(request("/api/auth/me", "GET", undefined, cookie))).status, 401);
  } finally {
    await orm.close();
    await rm(directory, { recursive: true, force: true });
  }
});
