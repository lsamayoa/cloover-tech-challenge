import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { calculateQuote } from "@/domain/quote/pricing";
import { parseQuoteInputs, parseQuoteRequest } from "@/domain/quote/validation";

const request = (monthlyConsumptionKwh = 400, systemSizeKw = 6, downPayment = 1200) => ({
  fullName: "Alex Rivera", email: "alex@example.com", address: "Berlin", monthlyConsumptionKwh, systemSizeKw, downPayment,
});

test("risk thresholds and three rounded offers", () => {
  const a = calculateQuote(parseQuoteRequest(request()).inputs);
  assert.equal(a.riskBand, "A");
  assert.equal(a.systemPriceCents, 720000);
  assert.equal(a.principalCents, 600000);
  assert.deepEqual(a.offers.map(o => o.termYears), [5, 10, 15]);
  assert.deepEqual(a.offers.map(o => o.aprBasisPoints), [690, 690, 690]);
  assert.deepEqual(a.offers.map(o => o.monthlyPaymentCents), [11852, 6936, 5359]);
  assert.equal(calculateQuote(parseQuoteRequest(request(400, 6.01)).inputs).riskBand, "B");
  assert.equal(calculateQuote(parseQuoteRequest(request(250, 6)).inputs).riskBand, "B");
  assert.equal(calculateQuote(parseQuoteRequest(request(249, 6)).inputs).riskBand, "C");
});

test("input bounds and precision", () => {
  assert.equal(parseQuoteInputs({ monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 }).downPaymentCents, 120000);
  assert.equal(parseQuoteRequest(request(0, 0.1, 0)).inputs.systemSizeHundredthsKw, 10);
  assert.equal(parseQuoteRequest(request(10000, 30, 35999.99)).inputs.downPaymentCents, 3599999);
  assert.equal(parseQuoteRequest({ ...request(), downPayment: undefined }).inputs.downPaymentCents, 0);
  for (const value of [request(-1), request(10001), request(1.5), request(400, 0.09), request(400, 30.01), request(400, 6.001), request(400, 6, 7200), request(400, 6, 0.001)]) {
    assert.throws(() => parseQuoteRequest(value), z.ZodError);
  }
  assert.throws(() => parseQuoteInputs({ monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 7200 }), z.ZodError);
});
