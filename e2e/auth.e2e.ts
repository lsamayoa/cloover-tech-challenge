import { expect, test } from "@playwright/test";
import { mainNav, registerViaApi, signInViaForm, uniqueUser } from "./support";

test.describe("signed-out visitors", () => {
  test("are sent to Login from protected pages", async ({ page }) => {
    for (const path of ["/", "/quotes", "/quotes/new", "/admin/quotes"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/login$/);
    }
    await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
    await expect(mainNav(page).getByRole("link")).toHaveText(["Register", "Login"]);
  });

  test("register, sign in, and sign out through the forms", async ({ page }) => {
    const user = uniqueUser("Register");
    await page.goto("/register");
    await page.getByLabel("Full name").fill(user.fullName);
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/login\?registered=1$/);
    await expect(page.getByRole("status")).toHaveText("Account created. Sign in to continue.");
    await signInViaForm(page, user);

    await expect(page.getByRole("heading", { name: "New quote" })).toBeVisible();
    const nav = mainNav(page);
    await expect(nav.getByRole("link")).toHaveText(["New quote", "My quotes"]);
    await expect(nav.getByRole("link", { name: "New quote" })).toHaveAttribute("aria-current", "page");
    const cookie = (await page.context().cookies()).find(entry => entry.name === "gq_session");
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });

    await page.goto("/login");
    await expect(page, "a signed-in User skips Login").toHaveURL(/\/quotes\/new$/);

    await nav.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await page.context().cookies()).some(entry => entry.name === "gq_session" && entry.value)).toBe(false);
    await page.goto("/quotes");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("registration shows field errors and keeps what was typed, except the password", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Short Password");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please review the highlighted fields.");
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#password-error")).toBeVisible();
    await expect(page.getByLabel("Full name")).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByLabel("Full name")).toHaveValue("Short Password");
    await expect(page.getByLabel("Email")).toHaveValue("not-an-email");
    await expect(page.getByLabel("Password")).toHaveValue("");
  });

  test("registration refuses an email that is already taken, whatever its case", async ({ page }) => {
    const user = uniqueUser("Taken");
    await registerViaApi(page.request, user);
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Someone Else");
    await page.getByLabel("Email").fill(user.email.toUpperCase());
    await page.getByLabel("Password").fill("another-long-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator("#email-error")).toHaveText("An account with this email already exists.");
    await expect(page).toHaveURL(/\/register$/);
  });

  test("a wrong password gets one generic message", async ({ page }) => {
    const user = uniqueUser("Wrong");
    await registerViaApi(page.request, user);
    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Invalid email or password.");
    await expect(page.getByLabel("Email")).toHaveValue(user.email);
    await expect(page).toHaveURL(/\/login$/);
  });

  test("an unknown Keycloak error code shows nothing, and a listed one is explained", async ({ page }) => {
    await page.goto("/login?error=keycloak_cancelled");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Keycloak sign-in was cancelled.");
    await page.goto("/login?error=__proto__");
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });

  test("Keycloak is unavailable when it is not configured", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("link", { name: /Keycloak/ })).toHaveCount(0);
    await page.goto("/api/auth/keycloak/start");
    await expect(page).toHaveURL(/\/login\?error=keycloak_unavailable$/);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Keycloak sign-in is not available. Use your email and password.");
  });
});
