import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN } from "./settings";
import { createQuoteViaApi, signedInUser, signInViaApi } from "./support";

/** WCAG 2.1 A and AA rules, which axe can check automatically; manual review still covers the rest. */
async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = violations.flatMap(({ id, impact, nodes }) =>
    nodes.map(node => `${impact} ${id} at ${node.target.join(" ")}: ${node.failureSummary?.split("\n").slice(1).join(" ").trim()}`));
  expect(summary).toEqual([]);
}

test.describe("WCAG 2.1 AA scan", () => {
  for (const path of ["/login", "/register"]) {
    test(`${path} while signed out`, async ({ page }) => {
      await page.goto(path);
      await expectNoViolations(page);
    });
  }

  test("New quote, including its field errors", async ({ page }) => {
    await signedInUser(page, "A11yForm");
    await page.goto("/quotes/new");
    await expectNoViolations(page);
    await page.getByRole("button", { name: "Get pre-qualification" }).click();
    await expect(page.locator("#address-error")).toBeVisible();
    await expectNoViolations(page);
  });

  test("a quote result with its schedule, and My quotes", async ({ page }) => {
    await signedInUser(page, "A11yResult");
    const { id } = await createQuoteViaApi(page);
    await page.goto(`/quotes/${id}`);
    await expect(page.locator("#amortization-schedule")).toBeVisible();
    await expectNoViolations(page);
    await page.goto("/quotes");
    await expectNoViolations(page);
  });

  test("Admin quotes", async ({ page }) => {
    await signInViaApi(page, E2E_ADMIN);
    await page.goto("/admin/quotes");
    await expect(page.getByRole("heading", { name: "Admin quotes" })).toBeVisible();
    await expectNoViolations(page);
  });
});
