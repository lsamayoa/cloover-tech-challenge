import "server-only";
import { z } from "zod";
import type { SignInTransaction, UserAccount } from "@/domain/auth/model";
import type { Quote } from "@/domain/quote/model";

export const SESSION_COOKIE = "gq_session";
export const SESSION_MAX_AGE_SECONDS = 604800;

const secureAttribute = (request: Request) => new URL(request.url).protocol === "https:" ? "; Secure" : "";

export function sessionToken(cookieHeader: string | null): string | undefined {
  return cookieHeader?.split(";").map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
}

export function sessionCookie(token: string, request: Request): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secureAttribute(request)}`;
}

export function clearSessionCookie(request: Request): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureAttribute(request)}`;
}

/** Cookie options for Server Actions, matching `sessionCookie`. `secure` follows the request protocol. */
export function sessionCookieOptions(secure: boolean, maxAge = SESSION_MAX_AGE_SECONDS) {
  return { httpOnly: true, sameSite: "lax", path: "/", maxAge, secure } as const;
}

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
  const value = cookieHeader?.split(";").map(part => part.trim()).find(part => part.startsWith(`${TRANSACTION_COOKIE}=`))?.slice(TRANSACTION_COOKIE.length + 1);
  if (!value) return null;
  try {
    return transactionSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch {
    return null;
  }
}

/** A 302 browser redirect. `Response.redirect` is not used because its headers are immutable and `withRoute` adds one. */
export function found(request: Request, location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: new URL(location, request.url).href });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

export const publicUser = (user: UserAccount) => ({ id: user.id, fullName: user.fullName, email: user.email, role: user.role });

export const quoteDto = (quote: Quote) => ({
  id: quote.id,
  createdAt: quote.createdAt.toISOString(),
  contact: quote.contact,
  inputs: { monthlyConsumptionKwh: quote.inputs.monthlyConsumptionKwh, systemSizeKw: quote.inputs.systemSizeHundredthsKw / 100, downPaymentCents: quote.inputs.downPaymentCents },
  result: { currency: "EUR", systemPriceCents: quote.systemPriceCents, principalCents: quote.principalCents, riskBand: quote.riskBand },
  offers: quote.offers,
});

export const quoteSummaryDto = (quote: Quote) => ({
  id: quote.id,
  createdAt: quote.createdAt.toISOString(),
  systemSizeKw: quote.inputs.systemSizeHundredthsKw / 100,
  systemPriceCents: quote.systemPriceCents,
  riskBand: quote.riskBand,
});
