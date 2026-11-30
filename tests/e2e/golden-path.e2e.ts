import { expect, test } from "@playwright/test";
import { mainNav, uniqueUser } from "./support";

/**
 * The brief's end-to-end path through the forms only, with no API shortcuts: register, sign in, request a
 * pre-qualification, view the result, and find it again in My quotes.
 */
test("register → sign in → get pre-qualification → view results → My quotes", async ({ page }) => {
  const user = uniqueUser("Golden");

  await page.goto("/register");
  await page.getByLabel("Full name").fill(user.fullName);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1$/);

  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/quotes\/new$/);

  await expect(page.getByLabel("Full name"), "contact details are prefilled from the account").toHaveValue(user.fullName);
  await expect(page.getByLabel("Email")).toHaveValue(user.email);
  await page.getByLabel("Address").fill("Unter den Linden 5, Berlin");
  await page.getByLabel("Monthly consumption (kWh)").fill("300");
  await page.getByLabel("System size (kW)").fill("10");
  await page.getByLabel("Down payment (EUR)").fill("2000");
  await page.getByRole("button", { name: "Get pre-qualification" }).click();

  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
  await expect(page.getByText("System price €12,000.00 · Amount to finance €10,000.00 · Risk band B")).toBeVisible();
  await expect(page.locator(".offer strong")).toHaveText(["€207.10 / mo", "€126.14 / mo", "€100.83 / mo"]);
  const resultUrl = page.url();

  await mainNav(page).getByRole("link", { name: "My quotes" }).click();
  const rows = page.locator(".table-scroll tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("10 kW");
  await expect(rows.first()).toContainText("€12,000.00");
  await expect(rows.first()).toContainText("B");
  await rows.first().getByRole("link").click();
  await expect(page).toHaveURL(resultUrl);
});
