import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("API edge cases: cookies, malformed bodies, expiry, Admin detail access, and safe 500s", async () => {
  const directory = await mkdtemp(join(tmpdir(), "greenquote-api-edges-"));
  process.env.DATABASE_URL = join(directory, "test.sqlite");
  process.env.LOG_LEVEL = "silent";
  const { getOrm, createScope } = await import("@/server/composition-root");
  const { SessionSchema } = await import("@/domain/auth/entities");
  const { apiResponseSchemas } = await import("@/server/api-contract");
  const { withRoute } = await import("@/server/with-route");
  const register = (await import("@/app/api/auth/register/route")).POST;
  const login = (await import("@/app/api/auth/login/route")).POST;
  const logout = (await import("@/app/api/auth/logout/route")).POST;
  const me = (await import("@/app/api/auth/me/route")).GET;
  const quotes = await import("@/app/api/quotes/route");
  const detail = (await import("@/app/api/quotes/[id]/route")).GET;
  const adminQuotes = (await import("@/app/api/admin/quotes/route")).GET;
  const orm = await getOrm();
  await orm.migrator.up();

  const request = (path: string, init: { method?: string; body?: unknown; raw?: string; cookie?: string; origin?: string } = {}) => {
    const body = init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
    return new Request(`${init.origin ?? "http://localhost:3000"}${path}`, {
      method: init.method ?? "GET",
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(init.cookie ? { cookie: init.cookie } : {}) },
      ...(body === undefined ? {} : { body }),
    });
  };
  const errorOf = async (response: Response) => apiResponseSchemas.error.parse(await response.json()).error;
  const signIn = async (email: string) => {
    const response = await login(request("/api/auth/login", { method: "POST", body: { email, password: "a-long-test-password" } }));
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie")!.split(";")[0];
  };
  const quoteInput = { fullName: "Contact", email: "contact@example.com", address: "Berlin", monthlyConsumptionKwh: 120, systemSizeKw: 4.5, downPayment: 0 };

  try {
    // Malformed JSON is a client error with a request ID, never a 500.
    const malformed = await register(request("/api/auth/register", { method: "POST", raw: "{\"fullName\":" }));
    assert.equal(malformed.status, 422);
    assert.match(malformed.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);
    assert.equal((await errorOf(malformed)).code, "INVALID_JSON");
    assert.equal((await register(request("/api/auth/register", { method: "POST", raw: "" }))).status, 422);

    for (const [fullName, email] of [["Alex Rivera", "alex@example.com"], ["Jordan Lee", "jordan@example.com"]]) {
      assert.equal((await register(request("/api/auth/register", { method: "POST", body: { fullName, email, password: "a-long-test-password" } }))).status, 201);
    }
    const missingPassword = await login(request("/api/auth/login", { method: "POST", body: { email: "alex@example.com" } }));
    assert.equal(missingPassword.status, 401, "malformed credentials get the same answer as wrong ones");
    assert.deepEqual(await errorOf(missingPassword), { code: "INVALID_CREDENTIALS", message: "Invalid email or password." });
    assert.equal(missingPassword.headers.get("set-cookie"), null);

    // The session cookie follows the request protocol.
    const plain = await login(request("/api/auth/login", { method: "POST", body: { email: "alex@example.com", password: "a-long-test-password" } }));
    assert.match(plain.headers.get("set-cookie") ?? "", /^gq_session=[A-Za-z0-9_-]{43}; HttpOnly; SameSite=Lax; Path=\/; Max-Age=604800$/);
    const secure = await login(request("/api/auth/login", { method: "POST", origin: "https://greenquote.example", body: { email: "alex@example.com", password: "a-long-test-password" } }));
    assert.ok(secure.headers.get("set-cookie")!.endsWith("; Secure"));

    // Logout without a session still clears the cookie.
    const anonymousLogout = await logout(request("/api/auth/logout", { method: "POST" }));
    assert.equal(anonymousLogout.status, 200);
    assert.ok(anonymousLogout.headers.get("set-cookie")!.includes("Max-Age=0"));

    const alex = await signIn("alex@example.com");
    const jordan = await signIn("jordan@example.com");

    // Quote creation: auth comes before body parsing, and a low consumer gets band C pricing.
    assert.equal((await quotes.POST(request("/api/quotes", { method: "POST", body: quoteInput }))).status, 401);
    assert.equal((await errorOf(await quotes.POST(request("/api/quotes", { method: "POST", raw: "not json", cookie: alex })))).code, "INVALID_JSON");
    const missing = await errorOf(await quotes.POST(request("/api/quotes", { method: "POST", body: {}, cookie: alex })));
    assert.deepEqual(Object.keys(missing.fieldErrors ?? {}).sort(), ["address", "email", "fullName", "monthlyConsumptionKwh", "systemSizeKw"]);
    const first = apiResponseSchemas.quote.parse(await (await quotes.POST(request("/api/quotes", { method: "POST", body: quoteInput, cookie: alex }))).json()).quote;
    assert.equal(first.result.riskBand, "C");
    assert.deepEqual(first.offers.map(offer => offer.aprBasisPoints), [1190, 1190, 1190]);
    assert.deepEqual(first.inputs, { monthlyConsumptionKwh: 120, systemSizeKw: 4.5, downPaymentCents: 0 });
    await new Promise(resolve => setTimeout(resolve, 5));
    const second = (await (await quotes.POST(request("/api/quotes", { method: "POST", body: { ...quoteInput, monthlyConsumptionKwh: 300 }, cookie: alex }))).json()).quote;
    assert.equal(second.result.riskBand, "B");
    const listed = apiResponseSchemas.quotes.parse(await (await quotes.GET(request("/api/quotes", { cookie: alex }))).json());
    assert.deepEqual(listed.quotes.map(quote => quote.id), [second.id, first.id], "newest first");

    // Unknown and foreign quotes look the same; an Admin can open any quote.
    const unknown = await detail(request("/api/quotes/00000000-0000-4000-8000-000000000000", { cookie: alex }), { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000000" }) });
    assert.equal(unknown.status, 404);
    assert.deepEqual(await errorOf(unknown), { code: "NOT_FOUND", message: "Quote not found." });
    assert.equal((await detail(request(`/api/quotes/${first.id}`), { params: Promise.resolve({ id: first.id }) })).status, 401);
    assert.equal((await detail(request(`/api/quotes/${first.id}`, { cookie: jordan }), { params: Promise.resolve({ id: first.id }) })).status, 404);
    const scope = await createScope("test-admin-seed");
    assert.deepEqual(await scope.auth.ensureAdmin({ fullName: "Root Admin", email: "ROOT@example.com", password: "a-long-test-password" }), { created: true });
    assert.deepEqual(await scope.auth.ensureAdmin({ fullName: "Other Name", email: "root@example.com", password: "another-long-password" }), { created: false });
    const admin = await signIn("root@example.com");
    const adminDetail = await detail(request(`/api/quotes/${first.id}`, { cookie: admin }), { params: Promise.resolve({ id: first.id }) });
    assert.equal(adminDetail.status, 200);
    assert.equal(apiResponseSchemas.quote.parse(await adminDetail.json()).quote.contact.fullName, "Contact");
    assert.equal(apiResponseSchemas.user.parse(await (await me(request("/api/auth/me", { cookie: admin }))).json()).user.role, "admin");
    const adminList = apiResponseSchemas.adminQuotes.parse(await (await adminQuotes(request("/api/admin/quotes?q=%20%20ALEX%20", { cookie: admin }))).json());
    assert.equal(adminList.pagination.total, 2, "the owner search is trimmed and case-insensitive");
    assert.ok(adminList.quotes.every(quote => quote.owner.email === "alex@example.com"));
    assert.equal((await adminQuotes(request("/api/admin/quotes"))).status, 401);

    // An expired session is refused and removed.
    await orm.em.fork().nativeUpdate(SessionSchema.class, { tokenHash: { $ne: null } }, { expiresAt: new Date(Date.now() - 1000) });
    const expired = await me(request("/api/auth/me", { cookie: jordan }));
    assert.equal(expired.status, 401);
    assert.deepEqual(await errorOf(expired), { code: "UNAUTHENTICATED", message: "Sign in to continue." });
    assert.equal(await orm.em.fork().count(SessionSchema.class, {}), 4, "only the presented expired session is deleted");

    // An unexpected failure is logged server-side and returns a safe envelope.
    const failed = await withRoute(request("/api/boom"), "/api/boom", async () => { throw new Error("SQLITE_CORRUPT: secret path /var/db"); });
    assert.equal(failed.status, 500);
    assert.match(failed.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);
    const body = await failed.text();
    assert.deepEqual(JSON.parse(body), { error: { code: "INTERNAL_ERROR", message: "Something went wrong." } });
    assert.equal(body.includes("secret"), false);
  } finally {
    await orm.close();
    await rm(directory, { recursive: true, force: true });
  }
});
