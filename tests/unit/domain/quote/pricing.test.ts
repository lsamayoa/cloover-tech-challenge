import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { calculateQuote } from "@/domain/quote/pricing";
import type { QuoteInputs } from "@/domain/quote/model";

const quote = (monthlyConsumptionKwh: number, systemSizeKw: number, downPayment = 0) => calculateQuote({
  monthlyConsumptionKwh, systemSizeHundredthsKw: Math.round(systemSizeKw * 100), downPaymentCents: Math.round(downPayment * 100),
} satisfies QuoteInputs);

describe("risk band", () => {
  // The brief: A if consumption >= 400 and size <= 6 kW; B otherwise if consumption >= 250; C otherwise.
  const cases: Array<[kwh: number, kw: number, band: "A" | "B" | "C"]> = [
    [400, 6, "A"],
    [10000, 0.1, "A"],
    [400, 6.01, "B"],
    [10000, 30, "B"],
    [399, 6, "B"],
    [250, 6, "B"],
    [250, 30, "B"],
    [249, 6, "C"],
    [249, 0.1, "C"],
    [0, 0.1, "C"],
  ];
  for (const [kwh, kw, band] of cases) {
    test(`${kwh} kWh with ${kw} kW is band ${band}`, () => assert.equal(quote(kwh, kw).riskBand, band));
  }
});

describe("APR", () => {
  for (const [kwh, kw, band, aprBasisPoints] of [[400, 6, "A", 690], [300, 6, "B", 890], [100, 6, "C", 1190]] as const) {
    test(`band ${band} offers ${aprBasisPoints / 100}% on every term`, () => {
      assert.deepEqual(quote(kwh, kw).offers.map(offer => offer.aprBasisPoints), [aprBasisPoints, aprBasisPoints, aprBasisPoints]);
    });
  }
});

describe("price and principal", () => {
  test("the system price is 1,200 EUR per kW and the down payment reduces the principal", () => {
    const result = quote(400, 6, 1200);
    assert.equal(result.systemPriceCents, 720_000);
    assert.equal(result.principalCents, 600_000);
    assert.ok(result.offers.every(offer => offer.principalCents === 600_000), "every offer finances the same principal");
  });

  test("fractional kW are priced exactly in cents", () => {
    assert.equal(quote(400, 0.29).systemPriceCents, 34_800);
  });

  test("a principal that is not positive is refused", () => {
    assert.throws(() => quote(400, 6, 7200), /Invalid quote principal/);
    assert.throws(() => quote(400, 6, 8000), /Invalid quote principal/);
  });
});

describe("offers", () => {
  test("three offers for 5, 10, and 15 years", () => {
    assert.deepEqual(quote(400, 6).offers.map(offer => offer.termYears), [5, 10, 15]);
  });

  test("monthly payments are rounded to the cent", () => {
    assert.deepEqual(quote(400, 6, 1200).offers.map(offer => offer.monthlyPaymentCents), [11852, 6936, 5359]);
  });

  test("match an independent annuity calculation", () => {
    // Reference values from the textbook annuity formula P·r / (1 − (1 + r)^−n), evaluated in 40-digit decimal
    // arithmetic outside this code base (and equal to a spreadsheet's PMT). The same evaluation gives the commonly
    // published 193.33 for 10,000 at 6% over 5 years, which confirms the reference itself.
    // 10,000 EUR financed in band B (8.9%): 10 kW at 1,200 EUR minus 2,000 EUR down.
    assert.equal(quote(300, 10, 2000).offers[1].monthlyPaymentCents, 12614, "PMT(8.9%/12, 120, 10000) = 126.1352");
    // 36,000 EUR in band C (11.9%) over 15 years.
    assert.equal(quote(100, 30).offers[2].monthlyPaymentCents, 42975, "PMT(11.9%/12, 180, 36000) = 429.7471");
  });

  test("each payment clears its principal in exactly the term", () => {
    for (const offer of quote(100, 30).offers) {
      const monthlyRate = offer.aprBasisPoints / 10000 / 12;
      let balance = offer.principalCents;
      for (let month = 0; month < offer.termYears * 12; month++) balance = balance * (1 + monthlyRate) - offer.monthlyPaymentCents;
      assert.ok(Math.abs(balance) < offer.termYears * 12, `${offer.termYears} years leaves ${balance.toFixed(2)} cents`);
    }
  });

  test("longer terms cost less per month but more in total", () => {
    const { offers } = quote(100, 30);
    const monthly = offers.map(offer => offer.monthlyPaymentCents);
    const totals = offers.map(offer => offer.monthlyPaymentCents * offer.termYears * 12);
    assert.ok(monthly[0] > monthly[1] && monthly[1] > monthly[2], String(monthly));
    assert.ok(totals[0] < totals[1] && totals[1] < totals[2], String(totals));
  });
});
