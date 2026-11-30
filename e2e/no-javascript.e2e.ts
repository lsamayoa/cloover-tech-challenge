import { expect, test } from "@playwright/test";
import { signInViaApi, registerViaApi, uniqueUser } from "./support";

// Runs in the "no-javascript" project: the forms post to Server Actions, so the server validates and saves.
test("without JavaScript the server validates the form and saves a quote", async ({ page }) => {
  const user = uniqueUser("NoJs");
  await registerViaApi(page.request, user);
  await signInViaApi(page, user);
  await page.goto("/quotes/new");
  await page.getByLabel("System size (kW)").fill("45");
  await page.getByRole("button", { name: "Get pre-qualification" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please review the highlighted fields.");
  await expect(page.locator("#address-error")).toHaveText("Enter the installation address.");
  await expect(page.locator("#systemSizeKw-error")).toHaveText("Enter 0.1 to 30 kW with at most two decimals.");

  await page.getByLabel("Address").fill("Karl-Marx-Allee 1, Berlin");
  await page.getByLabel("System size (kW)").fill("6");
  await page.getByRole("button", { name: "Get pre-qualification" }).click();
  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Risk band A")).toBeVisible();
});
