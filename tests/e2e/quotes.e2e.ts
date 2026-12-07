import { expect, test, type Page } from "@playwright/test";
import { createQuoteViaApi, mainNav, signedInUser, signInViaApi, uniqueUser, registerViaApi } from "./support";

const preview = (page: Page) => page.getByRole("complementary", { name: "Live system estimate" });

test("the New quote form prefills the account and previews prices as numbers change", async ({ page }) => {
  const user = await signedInUser(page, "Preview");
  await page.goto("/quotes/new");
  await expect(page.getByLabel("Full name")).toHaveValue(user.fullName);
  await expect(page.getByLabel("Email")).toHaveValue(user.email);

  const estimate = preview(page);
  await expect(estimate.locator("output")).toHaveText("€7,200.00");
  await page.getByLabel("System size (kW)").fill("10");
  await page.getByLabel("Down payment (EUR)").fill("2000");
  await expect(estimate.locator("output")).toHaveText("€12,000.00");
  await expect(estimate.getByText("€10,000.00")).toBeVisible();

  await page.getByLabel("System size (kW)").fill("31");
  await expect(estimate.getByRole("status")).toHaveText("Enter valid consumption, system size, and down payment to see an estimate.");
  await page.getByLabel("System size (kW)").fill("1");
  await page.getByLabel("Down payment (EUR)").fill("1200");
  await expect(estimate.getByRole("status"), "a down payment equal to the price is invalid").toBeVisible();
  await page.getByLabel("Down payment (EUR)").fill("1199.99");
  await expect(estimate.locator("output")).toHaveText("€1,200.00");
});

test("a field is checked when it loses focus, before anything is sent", async ({ page }) => {
  await signedInUser(page, "Blur");
  await page.goto("/quotes/new");
  const size = page.getByLabel("System size (kW)");
  await size.fill("45");
  await expect(page.locator("#systemSizeKw-error"), "no error while typing").toHaveCount(0);
  await size.blur();
  await expect(page.locator("#systemSizeKw-error")).toHaveText("Enter 0.1 to 30 kW with at most two decimals.");
  await expect(size).toHaveAttribute("aria-invalid", "true");
  await expect(size).toHaveAttribute("aria-describedby", "systemSizeKw-error");
  await size.fill("6");
  await expect(page.locator("#systemSizeKw-error"), "a fixed field clears at once").toHaveCount(0);
});

test("pressing submit still submits when the focused field's error pushes the button down", async ({ page }) => {
  await signedInUser(page, "Shift");
  await page.goto("/quotes/new");
  // Make the blur error as tall as it is when it wraps, as it does with CI's fonts.
  await page.addStyleTag({ content: ".field small { display: block; min-height: 3em; }" });
  await page.getByLabel("Down payment (EUR)").fill("7200");
  await page.getByRole("button", { name: "Get pre-qualification" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please review the highlighted fields.");
  await expect(page.getByLabel("Address")).toBeFocused();
});

test("an invalid form is stopped in the browser, then a valid one saves a result with its schedule", async ({ page }) => {
  await signedInUser(page, "Submit");
  await page.goto("/quotes/new");
  const posts: string[] = [];
  page.on("request", request => { if (request.method() === "POST") posts.push(request.url()); });
  await page.getByLabel("Down payment (EUR)").fill("7200");
  await page.getByRole("button", { name: "Get pre-qualification" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please review the highlighted fields.");
  await expect(page.locator("#address-error")).toHaveText("Enter the installation address.");
  await expect(page.getByLabel("Address"), "focus moves to the first invalid field").toBeFocused();
  expect(posts, "nothing is sent while the form is invalid").toEqual([]);
  await expect(page.locator("#downPayment-error")).toHaveText("Down payment must be less than the system price.");
  await expect(page.getByLabel("Down payment (EUR)"), "the form keeps what was typed").toHaveValue("7200");

  await page.getByLabel("Full name").fill("Robin Contact");
  await page.getByLabel("Email").fill("robin@example.com");
  await page.getByLabel("Address").fill("Unter den Linden 5, Berlin");
  await page.getByLabel("Monthly consumption (kWh)").fill("400");
  await page.getByLabel("System size (kW)").fill("6");
  await page.getByLabel("Down payment (EUR)").fill("1200");
  await expect(page.locator("#address-error"), "editing a field hides its old error").toHaveCount(0);
  await page.getByRole("button", { name: "Get pre-qualification" }).click();

  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Your quote inputs" })).toBeVisible();
  const facts = page.locator(".input-facts");
  for (const value of ["Robin Contact", "robin@example.com", "Unter den Linden 5, Berlin", "400 kWh", "6 kW", "€1,200.00"]) {
    await expect(facts.getByText(value, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("System price €7,200.00 · Amount to finance €6,000.00 · Risk band A")).toBeVisible();
  await expect(page.locator(".offer strong")).toHaveText(["€118.52 / mo", "€69.36 / mo", "€53.59 / mo"]);

  const schedule = page.locator("#amortization-schedule");
  const rows = schedule.locator(".schedule-table tbody tr");
  await expect(schedule.getByRole("button", { name: "10 years", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rows).toHaveCount(120);
  await expect(rows.last().locator("td").last()).toHaveText("€0.00");
  await schedule.getByRole("button", { name: "5 years", exact: true }).click();
  await expect(rows).toHaveCount(60);
  await expect(schedule.getByRole("button", { name: "5 years", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(rows.first().locator("td").nth(1)).toHaveText("€118.52");
  await page.getByRole("button", { name: "View schedule ↓ for 15 years" }).click();
  await expect(rows).toHaveCount(180);
  await expect(page.locator(".schedule-years"), "the mobile timeline is hidden on desktop").toBeHidden();

  await mainNav(page).getByRole("link", { name: "My quotes" }).click();
  await expect(page).toHaveURL(/\/quotes$/);
  await expect(page.locator(".table-scroll tbody tr")).toHaveCount(1);
  await expect(page.locator(".table-scroll tbody tr td").nth(1)).toHaveText("6 kW");
});

test("My quotes starts empty and pages through ten quotes at a time", async ({ page }) => {
  await signedInUser(page, "Pager");
  await page.goto("/quotes");
  await expect(page.getByText("No quotes yet. Create your first quote to see it here.")).toBeVisible();
  await expect(page.getByText("No quotes to show")).toBeVisible();

  const created = [];
  for (let index = 0; index < 11; index++) created.push(await createQuoteViaApi(page, { systemSizeKw: 1 + index, downPayment: 0 }));
  await page.goto("/quotes");
  const pages = page.getByRole("navigation", { name: "Quote pages" });
  await expect(pages.getByText("Showing 1–10 of 11 quotes")).toBeVisible();
  await expect(pages.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.locator(".table-scroll tbody tr")).toHaveCount(10);
  await expect(page.locator(".table-scroll tbody tr").first().locator("td").nth(1), "newest first").toHaveText("11 kW");
  await expect(pages.getByRole("link", { name: "Previous" })).toHaveCount(0);

  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/\/quotes\?page=2$/);
  await expect(pages.getByText("Showing 11–11 of 11 quotes")).toBeVisible();
  await expect(page.locator(".table-scroll tbody tr")).toHaveCount(1);
  await expect(pages.getByRole("link", { name: "Next" })).toHaveCount(0);

  await page.getByRole("link", { name: "View quote" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/quotes/${created[0].id}$`));
  await expect(mainNav(page).getByRole("link", { name: "My quotes" })).toHaveAttribute("aria-current", "page");

  await page.goto("/quotes?page=9");
  await expect(page.getByText("No quotes on this page.")).toBeVisible();
  await page.goto("/quotes?page=nonsense");
  await expect(page.getByText("Showing 1–10 of 11 quotes"), "an invalid page falls back to the first").toBeVisible();
});

test("another User's quote looks like a missing one", async ({ browser, page }) => {
  await signedInUser(page, "Owner");
  const quote = await createQuoteViaApi(page);

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  const stranger = uniqueUser("Stranger");
  await registerViaApi(other.request, stranger);
  await signInViaApi(other, stranger);
  const response = await other.goto(`/quotes/${quote.id}`);
  expect(response?.status()).toBe(404);
  await expect(other.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect((await other.request.get(`/api/quotes/${quote.id}`)).status()).toBe(404);
  await otherContext.close();

  expect((await page.goto("/quotes/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
});
