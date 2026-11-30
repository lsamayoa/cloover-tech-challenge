import assert from "node:assert/strict";
import test from "node:test";
import { amortizeOffer } from "@/domain/quote/amortization";
import { calculateQuote } from "@/domain/quote/pricing";

test("each saved offer yields a cent-balanced monthly schedule", () => {
  const offers = calculateQuote({ monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 120000 }).offers;
  for (const offer of offers) {
    const schedule = amortizeOffer(offer);
    assert.equal(schedule.rows.length, offer.termYears * 12);
    assert.equal(schedule.rows[0].balanceCents, offer.principalCents - schedule.rows[0].principalCents);
    assert.equal(schedule.rows.at(-1)?.balanceCents, 0);
    assert.equal(schedule.rows.at(-1)?.paymentCents, schedule.rows.at(-1)!.principalCents + schedule.rows.at(-1)!.interestCents);
    assert.equal(schedule.rows.reduce((sum, row) => sum + row.principalCents, 0), offer.principalCents);
    assert.equal(schedule.rows.reduce((sum, row) => sum + row.interestCents, 0), schedule.totalInterestCents);
    assert.equal(schedule.totalPaidCents, offer.principalCents + schedule.totalInterestCents);
    assert.ok(schedule.rows.slice(0, -1).every(row => row.paymentCents === offer.monthlyPaymentCents));
  }
  assert.notEqual(amortizeOffer(offers[1]).rows.at(-1)?.paymentCents, offers[1].monthlyPaymentCents);
});

test("a one-cent principal clears on the final payment", () => {
  const offer = calculateQuote({ monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 10, downPaymentCents: 11999 }).offers[0];
  const schedule = amortizeOffer(offer);
  assert.equal(offer.principalCents, 1);
  assert.equal(schedule.rows.at(-1)?.balanceCents, 0);
  assert.equal(schedule.totalPaidCents, 1);
});
