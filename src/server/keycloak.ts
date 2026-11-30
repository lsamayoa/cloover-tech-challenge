import "server-only";
import { z } from "zod";
import { IdentityProviderError, type SignInTransaction } from "@/domain/auth/identity-provider";
import { ApplicationError } from "@/domain/shared/errors";
import { cookieValue, secureAttribute } from "./cookies";
import { found } from "./http";

/** HTTP glue for Keycloak sign-in: the start-to-callback cookie and the login page's error codes. */

export const KEYCLOAK_CALLBACK_PATH = "/api/auth/keycloak/callback";

/** Carries state, nonce, and PKCE verifier from the start redirect to the callback, and is sent nowhere else. */
const TRANSACTION_COOKIE = "gq_oidc";
const TRANSACTION_COOKIE_PATH = "/api/auth/keycloak";
const TRANSACTION_MAX_AGE_SECONDS = 600;
const transactionSchema = z.object({ state: z.string().min(1), nonce: z.string().min(1), codeVerifier: z.string().min(1) });

export function transactionCookie(transaction: SignInTransaction, request: Request): string {
  const value = Buffer.from(JSON.stringify(transaction)).toString("base64url");
  return `${TRANSACTION_COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=${TRANSACTION_COOKIE_PATH}; Max-Age=${TRANSACTION_MAX_AGE_SECONDS}${secureAttribute(request)}`;
}

export function clearTransactionCookie(request: Request): string {
  return `${TRANSACTION_COOKIE}=; HttpOnly; SameSite=Lax; Path=${TRANSACTION_COOKIE_PATH}; Max-Age=0${secureAttribute(request)}`;
}

/** Returns null when the cookie is missing, expired, or malformed. */
export function readTransaction(cookieHeader: string | null): SignInTransaction | null {
  const value = cookieValue(cookieHeader, TRANSACTION_COOKIE);
  if (!value) return null;
  try {
    return transactionSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch {
    return null;
  }
}

/** Every `?error=` code the Keycloak routes send to the login page, with the message it shows. */
const LOGIN_ERRORS = {
  keycloak_cancelled: "Keycloak sign-in was cancelled.",
  keycloak_failed: "Keycloak sign-in failed. Try again.",
  keycloak_unavailable: "Keycloak sign-in is not available. Use your email and password.",
  account_exists: "An account with this email already exists; sign in with your password.",
} as const;

export type LoginError = keyof typeof LOGIN_ERRORS;

/** The message for a login page `error` query value; unknown values show nothing. */
export function loginErrorMessage(code: unknown): string | undefined {
  return typeof code === "string" && Object.hasOwn(LOGIN_ERRORS, code) ? LOGIN_ERRORS[code as LoginError] : undefined;
}

/** A 302 back to the login page with an error code the page can explain. */
export function redirectToLogin(request: Request, error: LoginError, cookies: string[] = []): Response {
  return found(request, `/login?error=${error}`, cookies);
}

/** The login page error for a failed callback, or null when the failure was unexpected. */
export function loginErrorFor(error: unknown): LoginError | null {
  if (error instanceof IdentityProviderError) return error.code === "KEYCLOAK_CANCELLED" ? "keycloak_cancelled" : "keycloak_failed";
  if (error instanceof ApplicationError) return error.code === "ACCOUNT_EXISTS" ? "account_exists" : "keycloak_failed";
  return null;
}
