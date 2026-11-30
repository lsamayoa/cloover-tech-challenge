import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { apiResponseSchemas } from "@/server/api-contract";
import { PASSWORD, QUOTE_INPUT, request, startTestApp, uniqueEmail, type TestApp } from "./harness";

let app: TestApp;
before(async () => { app = await startTestApp("hardening"); });
after(() => app.close());

describe("platform", () => {
  test("health checks the database and answers ok", async () => {
    const response = await app.routes.health(request("/api/health"));
    assert.equal(response.status, 200);
    apiResponseSchemas.health.parse(await response.json());
  });

  test("the OpenAPI document is public", async () => {
    assert.equal((await app.routes.openapi(request("/api/openapi"))).status, 200);
  });

  test("an unexpected failure returns a safe envelope with a request id and no internals", async () => {
    const { withRoute } = await import("@/server/with-route");
    const failed = await withRoute(request("/api/boom"), "/api/boom", async () => { throw new Error("SQLITE_CORRUPT: secret path /var/db"); });
    assert.equal(failed.status, 500);
    assert.match(failed.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/);
    const body = await failed.text();
    assert.deepEqual(JSON.parse(body), { error: { code: "INTERNAL_ERROR", message: "Something went wrong." } });
    assert.equal(body.includes("secret"), false);
  });
});

describe("cross-site protection", () => {
  test("JSON endpoints refuse bodies an HTML form could send", async () => {
    const { cookie } = await app.newUser("ContentType");
    for (const contentType of ["text/plain", "application/x-www-form-urlencoded", null]) {
      const response = await app.routes.quotes.POST(request("/api/quotes", { method: "POST", raw: JSON.stringify(QUOTE_INPUT), contentType, cookie }));
      assert.equal(response.status, 415, String(contentType));
      assert.equal((await response.json()).error.code, "UNSUPPORTED_MEDIA_TYPE");
    }
  });

  test("a JSON content type with a charset is accepted", async () => {
    const { cookie } = await app.newUser("Charset");
    const response = await app.routes.quotes.POST(request("/api/quotes", { raw: JSON.stringify(QUOTE_INPUT), contentType: "application/json; charset=utf-8", cookie }));
    assert.equal(response.status, 201);
  });

  test("mutating requests from another site are refused before anything runs", async () => {
    const { cookie } = await app.newUser("Origin");
    for (const origin of ["https://evil.example", "null"]) {
      const response = await app.routes.quotes.POST(request("/api/quotes", { body: QUOTE_INPUT, cookie, headers: { origin } }));
      assert.equal(response.status, 403, origin);
      assert.equal((await response.json()).error.code, "CROSS_ORIGIN");
    }
    const logout = await app.routes.logout(request("/api/auth/logout", { method: "POST", cookie, headers: { origin: "https://evil.example" } }));
    assert.equal(logout.status, 403, "a cross-site logout is refused too");
  });

  test("the host decides same-site, since a TLS proxy may change the scheme", async () => {
    const { cookie } = await app.newUser("SameSite");
    const sameHost = await app.routes.quotes.POST(request("/api/quotes", { body: QUOTE_INPUT, cookie, headers: { origin: "https://localhost:3000" } }));
    assert.equal(sameHost.status, 201);
    const proxied = await app.routes.quotes.POST(request("/api/quotes", {
      body: QUOTE_INPUT, cookie, headers: { origin: "https://greenquote.example", "x-forwarded-host": "greenquote.example" },
    }));
    assert.equal(proxied.status, 201);
  });

  test("safe methods are not origin-checked", async () => {
    const { cookie } = await app.newUser("SafeMethod");
    const response = await app.routes.quotes.GET(request("/api/quotes", { cookie, headers: { origin: "https://evil.example" } }));
    assert.equal(response.status, 200);
  });
});

describe("login hardening", () => {
  test("behind a TLS proxy the login cookie is Secure", async () => {
    const email = uniqueEmail("Proxy");
    await app.register("Proxy Tester", email);
    const response = await app.routes.login(request("/api/auth/login", { body: { email, password: PASSWORD }, headers: { "x-forwarded-proto": "https" } }));
    assert.equal(response.status, 200);
    assert.ok(response.headers.get("set-cookie")!.endsWith("; Secure"));
  });

  test("ten failed logins for one email lock that email with Retry-After", async () => {
    const email = uniqueEmail("Locked");
    await app.register("Locked Tester", email);
    const attempt = (password: string) => app.routes.login(request("/api/auth/login", { body: { email: ` ${email.toUpperCase()} `, password } }));
    for (let failure = 1; failure <= 10; failure++) assert.equal((await attempt("wrong-password")).status, 401, `failure ${failure}`);
    const locked = await attempt(PASSWORD);
    assert.equal(locked.status, 429, "even the right password waits");
    assert.equal((await locked.json()).error.code, "TOO_MANY_ATTEMPTS");
    const retryAfter = Number(locked.headers.get("retry-after"));
    assert.ok(retryAfter > 0 && retryAfter <= 900, `Retry-After ${retryAfter}`);
  });

  test("a locked email does not affect other emails", async () => {
    const locked = uniqueEmail("Victim");
    for (let failure = 0; failure < 10; failure++) await app.routes.login(request("/api/auth/login", { body: { email: locked, password: "wrong-password" } }));
    const other = await app.newUser("Bystander");
    assert.ok(other.cookie);
  });
});
