import "server-only";
import type { UserAccount } from "@/domain/auth/model";
import { ApplicationError } from "@/domain/shared/errors";
import type { Offer, Quote } from "@/domain/quote/model";

export const SESSION_COOKIE = "gq_session";
export const SESSION_MAX_AGE_SECONDS = 604800;

/**
 * Whether the browser reached us over HTTPS. Behind a TLS-terminating proxy such as Cloud Run the app itself sees
 * plain HTTP, so the proxy's `X-Forwarded-Proto` decides. API routes and Server Actions both use this one rule.
 */
export function isHttpsRequest(headers: Headers, url?: string): boolean {
  const forwarded = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === "https";
  return url ? new URL(url).protocol === "https:" : false;
}

/** The `; Secure` cookie attribute when the request arrived over HTTPS. */
export const secureAttribute = (request: Request) => isHttpsRequest(request.headers, request.url) ? "; Secure" : "";

/** Reads a JSON body. Requiring the JSON content type means a cross-site HTML form cannot produce a valid request. */
export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    throw new ApplicationError(415, "UNSUPPORTED_MEDIA_TYPE", "Send the body as JSON with Content-Type: application/json.");
  }
  return request.json();
}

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

/** EUR with two decimals. Storage and pricing stay in integer cents; only the JSON edge uses decimal euros. */
const euros = (cents: number) => cents / 100;

/** The brief's offer shape: `apr` is a percentage (6.9 = 6.9%) and amounts are EUR. */
const offerDto = (offer: Offer) => ({
  termYears: offer.termYears,
  apr: offer.aprBasisPoints / 100,
  principalUsed: euros(offer.principalCents),
  monthlyPayment: euros(offer.monthlyPaymentCents),
});

export const quoteDto = (quote: Quote) => ({
  id: quote.id,
  createdAt: quote.createdAt.toISOString(),
  contact: quote.contact,
  inputs: {
    monthlyConsumptionKwh: quote.inputs.monthlyConsumptionKwh,
    systemSizeKw: quote.inputs.systemSizeHundredthsKw / 100,
    downPayment: euros(quote.inputs.downPaymentCents),
  },
  result: { currency: "EUR", systemPrice: euros(quote.systemPriceCents), principal: euros(quote.principalCents), riskBand: quote.riskBand },
  offers: quote.offers.map(offerDto),
});

export const quoteSummaryDto = (quote: Quote) => ({
  id: quote.id,
  createdAt: quote.createdAt.toISOString(),
  systemSizeKw: quote.inputs.systemSizeHundredthsKw / 100,
  systemPrice: euros(quote.systemPriceCents),
  riskBand: quote.riskBand,
});
