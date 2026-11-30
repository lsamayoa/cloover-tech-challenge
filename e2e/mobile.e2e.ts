import { expect, test } from "@playwright/test";
import { createQuoteViaApi, signedInUser } from "./support";

test("on a phone, lists become cards and the schedule becomes a yearly timeline", async ({ page }) => {
  await signedInUser(page, "Mobile");
  const quote = await createQuoteViaApi(page, { downPayment: 0 });

  await page.goto("/quotes");
  await expect(page.locator(".table-scroll")).toBeHidden();
  await expect(page.locator(".mobile-row")).toHaveCount(1);
  await expect(page.locator(".mobile-row")).toContainText("€7,200.00 · Band A");

  await page.locator(".mobile-row").getByRole("link", { name: "View quote →" }).click();
  await expect(page).toHaveURL(new RegExp(`/quotes/${quote.id}$`));
  await expect(page.locator(".schedule-table-scroll")).toBeHidden();
  const years = page.locator(".schedule-year");
  await expect(years).toHaveCount(10);
  await expect(years.first().locator(".schedule-payment")).toHaveCount(12);
  await expect(years.last().getByRole("heading")).toHaveText("Year 10 · ending balance €0.00");
  await page.getByRole("button", { name: "5 years", exact: true }).click();
  await expect(years).toHaveCount(5);
});

test("on a phone, the New quote form and its preview stack in one column", async ({ page }) => {
  await signedInUser(page, "Stack");
  await page.goto("/quotes/new");
  const form = await page.getByRole("button", { name: "Get pre-qualification" }).boundingBox();
  const preview = await page.getByRole("complementary", { name: "Live system estimate" }).boundingBox();
  expect(form && preview).toBeTruthy();
  expect(preview!.y).toBeGreaterThan(form!.y);
  const width = page.viewportSize()!.width;
  expect(preview!.x + preview!.width).toBeLessThanOrEqual(width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
