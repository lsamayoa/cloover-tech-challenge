import assert from "node:assert/strict";
import test from "node:test";
import type { Quote } from "@/domain/quote/model";
import { clearSessionCookie, cookieValue, found, publicUser, quoteDto, quoteSummaryDto, sessionCookie, sessionCookieOptions, sessionToken } from "@/server/http";

const http = new Request("http://localhost:3000/api/auth/login");
const https = new Request("https://greenquote.example/api/auth/login");

test("cookieValue reads one exact cookie name from a Cookie header", () => {
  const header = "gq_session_old=stale; theme=dark;  gq_session=abc=def ; other=1";
  assert.equal(cookieValue(header, "gq_session"), "abc=def", "values may contain '=' and names may share a prefix");
  assert.equal(cookieValue(header, "theme"), "dark");
  assert.equal(cookieValue(header, "missing"), undefined);
  assert.equal(cookieValue(null, "gq_session"), undefined);
  assert.equal(cookieValue("", "gq_session"), undefined);
  assert.equal(sessionToken("gq_session=token-1"), "token-1");
  assert.equal(sessionToken("xgq_session=token-1"), undefined);
});

test("session cookies are HttpOnly, Lax, site-wide, and Secure only over HTTPS", () => {
  assert.equal(sessionCookie("t", http), "gq_session=t; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800");
  assert.equal(sessionCookie("t", https), "gq_session=t; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800; Secure");
  assert.equal(clearSessionCookie(http), "gq_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  assert.ok(clearSessionCookie(https).endsWith("; Secure"));
  assert.deepEqual(sessionCookieOptions(true), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 604800, secure: true });
  assert.deepEqual(sessionCookieOptions(false, 0), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0, secure: false });
});

test("found builds a mutable 302 with an absolute location and every cookie", () => {
  const response = found(http, "/login?error=keycloak_failed", ["a=1", "b=2"]);
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "http://localhost:3000/login?error=keycloak_failed");
  assert.deepEqual(response.headers.getSetCookie(), ["a=1", "b=2"]);
  response.headers.set("X-Request-Id", "r1");
  assert.equal(response.headers.get("x-request-id"), "r1");
  assert.equal(found(http, "https://keycloak.test/auth").headers.get("location"), "https://keycloak.test/auth");
});

test("DTOs expose public fields and convert stored units", () => {
  const createdAt = new Date("2026-12-01T09:30:00.000Z");
  assert.deepEqual(publicUser({ id: "u1", fullName: "Alex", email: "alex@example.com", role: "admin", createdAt }), { id: "u1", fullName: "Alex", email: "alex@example.com", role: "admin" });
  const offer = { termYears: 5, aprBasisPoints: 690, principalCents: 600000, monthlyPaymentCents: 11852 } as const;
  const quote: Quote = {
    id: "q1", ownerId: "u1", contact: { fullName: "C", email: "c@example.com", address: "Berlin" },
    inputs: { monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 615, downPaymentCents: 1200 },
    systemPriceCents: 738000, principalCents: 736800, riskBand: "B", offers: [offer, { ...offer, termYears: 10 }, { ...offer, termYears: 15 }], createdAt,
  };
  const dto = quoteDto(quote);
  assert.equal(dto.createdAt, "2026-12-01T09:30:00.000Z");
  assert.deepEqual(dto.inputs, { monthlyConsumptionKwh: 400, systemSizeKw: 6.15, downPayment: 12 });
  assert.deepEqual(dto.result, { currency: "EUR", systemPrice: 7380, principal: 7368, riskBand: "B" });
  assert.equal("ownerId" in dto, false, "the owner is not part of a quote response");
  assert.deepEqual(quoteSummaryDto(quote), { id: "q1", createdAt: "2026-12-01T09:30:00.000Z", systemSizeKw: 6.15, systemPrice: 7380, riskBand: "B" });
  assert.deepEqual(dto.offers[0], { termYears: 5, apr: 6.9, principalUsed: 6000, monthlyPayment: 118.52 }, "offers use the brief's field names");
});
