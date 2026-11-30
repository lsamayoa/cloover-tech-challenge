import "server-only";
import type { UserAccount } from "@/domain/auth/model";
import type { Quote } from "@/domain/quote/model";

export function sessionToken(cookieHeader: string | null): string | undefined {
  return cookieHeader?.split(";").map(part => part.trim()).find(part => part.startsWith("gq_session="))?.slice("gq_session=".length);
}

export function sessionCookie(token: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `gq_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${secure}`;
}

export function clearSessionCookie(request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `gq_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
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
