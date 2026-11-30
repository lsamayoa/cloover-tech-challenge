import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

type Handler = (request: Request) => Promise<Response>;
// Each test file runs in its own process, so this database and the process-wide login limiter are this file's own.
let directory = "";
let closeDatabase: () => Promise<void>;
let register: Handler, login: Handler, logout: Handler;
let quotes: { GET: Handler; POST: Handler };

type Init = { method?: string; body?: string; contentType?: string | null; headers?: Record<string, string> };
const request = (path: string, { method = "POST", body, contentType = "application/json", headers = {} }: Init = {}) =>
  new Request(`http://localhost:3000${path}`, {
    method,
    headers: { ...(contentType ? { "Content-Type": contentType } : {}), ...headers },
    ...(body === undefined ? {} : { body }),
  });
const json = (value: unknown) => JSON.stringify(value);
const account = { fullName: "Alex Rivera", email: "alex@example.com", password: "a-long-test-password" };
const quote = { fullName: "Alex", email: "alex@example.com", address: "Berlin", monthlyConsumptionKwh: 400, systemSizeKw: 6 };
let session = "";

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "greenquote-hardening-"));
  process.env.DATABASE_URL = join(directory, "test.sqlite");
  process.env.LOG_LEVEL = "silent";
  const { getOrm } = await import("@/server/composition-root");
  register = (await import("@/app/api/auth/register/route")).POST;
  login = (await import("@/app/api/auth/login/route")).POST;
  logout = (await import("@/app/api/auth/logout/route")).POST;
  quotes = await import("@/app/api/quotes/route");
  const orm = await getOrm();
  closeDatabase = () => orm.close(true);
  await orm.migrator.up();
  assert.equal((await register(request("/api/auth/register", { body: json(account) }))).status, 201);
  const signedIn = await login(request("/api/auth/login", { body: json({ email: account.email, password: account.password }) }));
  session = signedIn.headers.get("set-cookie")!.split(";")[0];
});
after(async () => {
  await closeDatabase();
  await rm(directory, { recursive: true, force: true });
});

test("JSON endpoints refuse bodies that are not declared as JSON, which an HTML form could send", async () => {
  for (const contentType of ["text/plain", "application/x-www-form-urlencoded", null]) {
    const response = await quotes.POST(request("/api/quotes", { body: json(quote), contentType, headers: { cookie: session } }));
    assert.equal(response.status, 415, String(contentType));
    assert.equal((await response.json()).error.code, "UNSUPPORTED_MEDIA_TYPE");
  }
  const withCharset = await quotes.POST(request("/api/quotes", { body: json(quote), contentType: "application/json; charset=utf-8", headers: { cookie: session } }));
  assert.equal(withCharset.status, 201);
});

test("mutating requests from another site are refused before anything runs", async () => {
  for (const origin of ["https://evil.example", "null"]) {
    const response = await quotes.POST(request("/api/quotes", { body: json(quote), headers: { cookie: session, origin } }));
    assert.equal(response.status, 403, origin);
    assert.equal((await response.json()).error.code, "CROSS_ORIGIN");
  }
  const loggedOut = await logout(request("/api/auth/logout", { contentType: null, headers: { cookie: session, origin: "https://evil.example" } }));
  assert.equal(loggedOut.status, 403, "a cross-site logout is refused too");
  const sameSite = await quotes.POST(request("/api/quotes", { body: json(quote), headers: { cookie: session, origin: "https://localhost:3000" } }));
  assert.equal(sameSite.status, 201, "the scheme may differ behind a TLS proxy; the host decides");
  const proxied = await quotes.POST(request("/api/quotes", {
    body: json(quote), headers: { cookie: session, origin: "https://greenquote.example", "x-forwarded-host": "greenquote.example" },
  }));
  assert.equal(proxied.status, 201);
  const reads = await quotes.GET(request("/api/quotes", { method: "GET", contentType: null, headers: { cookie: session, origin: "https://evil.example" } }));
  assert.equal(reads.status, 200, "safe methods are not origin-checked");
});

test("behind a TLS proxy the login cookie is Secure", async () => {
  const response = await login(request("/api/auth/login", {
    body: json({ email: account.email, password: account.password }), headers: { "x-forwarded-proto": "https" },
  }));
  assert.equal(response.status, 200);
  assert.ok(response.headers.get("set-cookie")!.endsWith("; Secure"));
});

test("ten failed logins for one email lock that email with Retry-After", async () => {
  const attempt = (password: string) => login(request("/api/auth/login", { body: json({ email: " ALEX@example.com ", password }) }));
  for (let failure = 1; failure <= 10; failure++) assert.equal((await attempt("wrong-password")).status, 401, `failure ${failure}`);
  const locked = await attempt(account.password);
  assert.equal(locked.status, 429, "even the right password waits");
  assert.equal((await locked.json()).error.code, "TOO_MANY_ATTEMPTS");
  const retryAfter = Number(locked.headers.get("retry-after"));
  assert.ok(retryAfter > 0 && retryAfter <= 900, `Retry-After ${retryAfter}`);
  const other = await login(request("/api/auth/login", { body: json({ email: "someone@example.com", password: "wrong-password" }) }));
  assert.equal(other.status, 401, "other emails are unaffected");
});
