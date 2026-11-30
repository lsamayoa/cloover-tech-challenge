import assert from "node:assert/strict";
import test from "node:test";
import type { Quote } from "@/domain/quote/model";
import { publicUser, quoteDto, quoteSummaryDto } from "@/server/api-dto";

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
