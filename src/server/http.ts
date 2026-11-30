import "server-only";
import type { UserAccount } from "@/domain/auth/model";
import type { Quote } from "@/domain/quote/model";

export const SESSION_COOKIE = "gq_session";
export const SESSION_MAX_AGE_SECONDS = 604800;

export function sessionToken(cookieHeader: string | null): string | undefined {
  return cookieHeader?.split(";").map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
}

export function sessionCookie(token: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function clearSessionCookie(request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

/** Cookie options for Server Actions, matching `sessionCookie`. `secure` follows the request protocol. */
export function sessionCookieOptions(secure: boolean, maxAge = SESSION_MAX_AGE_SECONDS) {
  return { httpOnly: true, sameSite: "lax", path: "/", maxAge, secure } as const;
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
