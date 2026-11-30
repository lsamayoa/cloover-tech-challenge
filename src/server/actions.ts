"use server";

import { cookies, headers } from "next/headers";
import { SESSION_COOKIE, sessionCookieOptions } from "./http";
import { IdentityProviderError } from "@/domain/auth/identity-provider";
import { ApplicationError } from "@/domain/shared/errors";
import { type FormState, withAction } from "./with-action";

/** Matches the API: the session cookie is Secure whenever the request arrived over HTTPS. */
async function isHttps() {
  return (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
}

/** The browser-facing origin, for absolute URLs such as Keycloak's post-logout redirect. */
async function requestOrigin() {
  return `${await isHttps() ? "https" : "http"}://${(await headers()).get("host")}`;
}

/** Form fields arrive as strings; the quote schemas expect numbers, as in the JSON API. */
function quoteBody(formData: FormData) {
  const text = (name: string) => String(formData.get(name) ?? "");
  const number = (name: string, empty: number | null) => text(name).trim() === "" ? empty : Number(text(name));
  return {
    fullName: text("fullName"),
    email: text("email"),
    address: text("address"),
    monthlyConsumptionKwh: number("monthlyConsumptionKwh", null),
    systemSizeKw: number("systemSizeKw", null),
    downPayment: number("downPayment", 0),
  };
}

export async function registerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return withAction("register", formData, async ({ auth }) => {
    await auth.register({ fullName: formData.get("fullName"), email: formData.get("email"), password: formData.get("password") });
    return "/login?registered=1";
  });
}

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return withAction("login", formData, async ({ auth }) => {
    const { token } = await auth.login({ email: formData.get("email"), password: formData.get("password") });
    (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(await isHttps()));
    return "/quotes/new";
  });
}

/**
 * Revokes the GreenQuote session. A session started through Keycloak then continues to Keycloak's logout endpoint,
 * which ends the Keycloak session too and returns to the login page. Keycloak only accepts the registered
 * post-logout URL, so the Host header cannot turn this into an open redirect.
 */
export async function logoutAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return withAction("logout", formData, async ({ auth, identity, logger }) => {
    const store = await cookies();
    const { idToken } = await auth.logout(store.get(SESSION_COOKIE)?.value);
    store.set(SESSION_COOKIE, "", sessionCookieOptions(await isHttps(), 0));
    if (!idToken || !identity) return "/login";
    try {
      return await identity.endSessionUrl(idToken, `${await requestOrigin()}/login`);
    } catch (error) {
      // The local session is already gone; Keycloak being unreachable must not block sign-out.
      logger.warn("auth.keycloak_logout_failed", { code: error instanceof IdentityProviderError ? error.code : "KEYCLOAK_FAILED" });
      return "/login";
    }
  });
}

export async function createQuoteAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return withAction("createQuote", formData, async ({ auth, quotes }) => {
    // Every action checks the session itself; the page that rendered the form is no guarantee.
    let user;
    try { user = await auth.currentUser((await cookies()).get(SESSION_COOKIE)?.value); }
    catch (error) { if (error instanceof ApplicationError && error.status === 401) return "/login"; throw error; }
    return `/quotes/${(await quotes.create(user, quoteBody(formData))).id}`;
  });
}
