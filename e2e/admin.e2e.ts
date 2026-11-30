import { expect, test, type Browser } from "@playwright/test";
import { E2E_ADMIN } from "./settings";
import { createQuoteViaApi, mainNav, signedInUser, signInViaForm } from "./support";

/** Creates a User with `count` quotes in their own browser context and returns them. */
async function ownerWithQuotes(browser: Browser, label: string, count: number) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const user = await signedInUser(page, label);
  const quotes = [];
  for (let index = 0; index < count; index++) quotes.push(await createQuoteViaApi(page, { fullName: `Contact of ${label}` }));
  await context.close();
  return { user, quotes };
}

test("a regular User gets a real 403 from Admin quotes and no Admin link", async ({ page }) => {
  await signedInUser(page, "Regular");
  await page.goto("/quotes");
  await expect(mainNav(page).getByRole("link", { name: "Admin quotes" })).toHaveCount(0);
  const response = await page.goto("/admin/quotes");
  expect(response?.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  expect((await page.request.get("/api/admin/quotes")).status()).toBe(403);
});

test("the seeded Admin filters all quotes by owner and opens any of them", async ({ browser, page }) => {
  const alpha = await ownerWithQuotes(browser, "Alpha", 2);
  const beta = await ownerWithQuotes(browser, "Beta", 1);

  await signInViaForm(page, E2E_ADMIN);
  const adminLink = mainNav(page).getByRole("link", { name: "Admin quotes" });
  await expect(adminLink).toBeVisible();
  await adminLink.click();
  await expect(page.getByRole("heading", { name: "Admin quotes" })).toBeVisible();
  await expect(page.getByText(`${E2E_ADMIN.fullName} · Admin`)).toBeVisible();

  const search = page.getByLabel("Search by owner name or email");
  const rows = page.locator(".table-scroll tbody tr");
  await search.fill(alpha.user.email.toUpperCase());
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/admin\/quotes\?q=/);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(alpha.user.fullName);
  await expect(search).toHaveValue(alpha.user.email.toUpperCase());

  await search.fill(beta.user.fullName.split(" ")[1]);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(beta.user.email);

  await search.fill(`Contact of Alpha`);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No quotes match this owner search."), "Quote Contact details are not searched").toBeVisible();

  await page.goto(`/admin/quotes?q=${encodeURIComponent(beta.user.email)}`);
  await rows.first().getByRole("link", { name: "View quote" }).click();
  await expect(page).toHaveURL(new RegExp(`/quotes/${beta.quotes[0].id}$`));
  await expect(page.getByText("Contact of Beta")).toBeVisible();
});

test("the owner search survives paging", async ({ browser, page }) => {
  const busy = await ownerWithQuotes(browser, "Busy", 11);
  await signInViaForm(page, E2E_ADMIN);
  await page.goto(`/admin/quotes?q=${encodeURIComponent(busy.user.email)}`);
  const pages = page.getByRole("navigation", { name: "Quote pages" });
  await expect(pages.getByText("Showing 1–10 of 11 quotes")).toBeVisible();
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent(busy.user.email).replace(/\./g, "\\.")}&page=2$`));
  await expect(pages.getByText("Showing 11–11 of 11 quotes")).toBeVisible();
  await expect(page.getByLabel("Search by owner name or email")).toHaveValue(busy.user.email);
  await pages.getByRole("link", { name: "Previous" }).click();
  await expect(page.locator(".table-scroll tbody tr")).toHaveCount(10);
});
