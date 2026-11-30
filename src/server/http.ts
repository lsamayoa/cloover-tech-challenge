import "server-only";
import type { UserAccount } from "@/domain/auth/model";
import type { Quote } from "@/domain/quote/model";

export const SESSION_COOKIE = "gq_session";
export const SESSION_MAX_AGE_SECONDS = 604800;

/** The `; Secure` cookie attribute when the request arrived over HTTPS. */
export const secureAttribute = (request: Request) => new URL(request.url).protocol === "https:" ? "; Secure" : "";

/** Reads one cookie from a `Cookie` request header. */
export function cookieValue(cookieHeader: string | null, name: string): string | undefined {
  return cookieHeader?.split(";").map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

export function sessionToken(cookieHeader: string | null): string | undefined {
  return cookieValue(cookieHeader, SESSION_COOKIE);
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
