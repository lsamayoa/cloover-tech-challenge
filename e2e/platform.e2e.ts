import { expect, test } from "@playwright/test";

test("health and the OpenAPI document are public", async ({ request }) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });
  expect(health.headers()["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);

  const openapi = await request.get("/api/openapi");
  expect(openapi.status()).toBe(200);
  const document = await openapi.json();
  expect(document.openapi).toMatch(/^3\.1/);
  expect(Object.keys(document.paths)).toEqual(expect.arrayContaining(["/api/quotes", "/api/admin/quotes", "/api/auth/login"]));
});

test("the API reference renders the generated document", async ({ page }) => {
  await page.goto("/api-docs");
  await expect(page).toHaveTitle("API reference · GreenQuote");
  await expect(page.getByText("/api/quotes", { exact: false }).first()).toBeVisible({ timeout: 30_000 });
});

test("protected JSON endpoints answer 401 without a session", async ({ request }) => {
  for (const path of ["/api/auth/me", "/api/quotes", "/api/admin/quotes"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
  }
});

test("every page sends security headers and hides the framework", async ({ request }) => {
  const response = await request.get("/login");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
});
