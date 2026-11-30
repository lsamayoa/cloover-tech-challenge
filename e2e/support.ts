import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./settings";

export type TestUser = { fullName: string; email: string; password: string };

/** A User no other test shares, so specs can run in parallel against one database. */
export function uniqueUser(label = "User"): TestUser {
  const id = randomUUID().slice(0, 8);
  return { fullName: `${label} ${id}`, email: `${label.toLowerCase().replace(/\W+/g, "-")}-${id}@example.com`, password: E2E_PASSWORD };
}

export const quoteInput = (overrides: Record<string, unknown> = {}) => ({
  fullName: "Quote Contact", email: "contact@example.com", address: "Alexanderplatz 1, Berlin",
  monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200, ...overrides,
});

/** Registers through the JSON API; the browser flow has its own spec. */
export async function registerViaApi(request: APIRequestContext, user: TestUser) {
  const response = await request.post("/api/auth/register", { data: user });
  expect(response.status(), await response.text()).toBe(201);
}

/** Signs in through the API; `page.request` shares the browser context's cookies, so the page is signed in too. */
export async function signInViaApi(page: Page, user: TestUser) {
  const response = await page.request.post("/api/auth/login", { data: { email: user.email, password: user.password } });
  expect(response.status(), await response.text()).toBe(200);
}

export async function signedInUser(page: Page, label?: string) {
  const user = uniqueUser(label);
  await registerViaApi(page.request, user);
  await signInViaApi(page, user);
  return user;
}

export async function createQuoteViaApi(page: Page, overrides: Record<string, unknown> = {}): Promise<{ id: string }> {
  const response = await page.request.post("/api/quotes", { data: quoteInput(overrides) });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).quote;
}

export async function signInViaForm(page: Page, user: Pick<TestUser, "email" | "password">) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/quotes\/new$/);
}

export const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
