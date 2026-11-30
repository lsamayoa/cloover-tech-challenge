import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { calculateQuote } from "@/domain/quote/pricing";
import { QuoteDomainService } from "@/domain/quote/service";

const domain = new QuoteDomainService();

test("risk bands set the APR for every offer", () => {
  const band = (monthlyConsumptionKwh: number, systemSizeHundredthsKw: number) => calculateQuote({ monthlyConsumptionKwh, systemSizeHundredthsKw, downPaymentCents: 0 });
  assert.equal(band(400, 600).riskBand, "A", "400 kWh at exactly 6 kW is still A");
  assert.equal(band(10000, 10).riskBand, "A");
  assert.equal(band(399, 600).riskBand, "B");
  assert.equal(band(10000, 601).riskBand, "B", "a large system drops a high consumer to B");
  assert.equal(band(250, 3000).riskBand, "B");
  assert.equal(band(249, 10).riskBand, "C");
  assert.equal(band(0, 10).riskBand, "C");
  assert.deepEqual(band(400, 600).offers.map(offer => offer.aprBasisPoints), [690, 690, 690]);
  assert.deepEqual(band(300, 600).offers.map(offer => offer.aprBasisPoints), [890, 890, 890]);
  assert.deepEqual(band(100, 600).offers.map(offer => offer.aprBasisPoints), [1190, 1190, 1190]);
});

test("longer terms cost less per month but more in total", () => {
  const { offers } = calculateQuote({ monthlyConsumptionKwh: 100, systemSizeHundredthsKw: 3000, downPaymentCents: 0 });
  assert.equal(offers[0].principalCents, 3_600_000);
  const monthly = offers.map(offer => offer.monthlyPaymentCents);
  assert.ok(monthly[0] > monthly[1] && monthly[1] > monthly[2], String(monthly));
  const totals = offers.map(offer => offer.monthlyPaymentCents * offer.termYears * 12);
  assert.ok(totals[0] < totals[1] && totals[1] < totals[2], String(totals));
  assert.ok(offers.every(offer => offer.monthlyPaymentCents * offer.termYears * 12 > offer.principalCents));
});

test("calculateQuote refuses a principal that is not positive", () => {
  assert.throws(() => calculateQuote({ monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 720000 }), /Invalid quote principal/);
  assert.throws(() => calculateQuote({ monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 800000 }), /Invalid quote principal/);
});

test("preview needs only numbers; evaluate also needs contact details", () => {
  const preview = domain.preview({ monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 });
  assert.deepEqual(preview.inputs, { monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 120000 });
  assert.equal(preview.result.systemPriceCents, 720000);
  assert.equal(preview.result.principalCents, 600000);

  const evaluated = domain.evaluate({ fullName: "Alex", email: "alex@example.com", address: "Berlin", monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 });
  assert.deepEqual(evaluated.contact, { fullName: "Alex", email: "alex@example.com", address: "Berlin" });
  assert.deepEqual({ ...evaluated, contact: undefined }, { contact: undefined, inputs: preview.inputs, ...preview.result });
  assert.throws(() => domain.evaluate({ monthlyConsumptionKwh: 400, systemSizeKw: 6 }), z.ZodError);
});

test("amortize delegates to the shared schedule", () => {
  const offer = domain.preview({ monthlyConsumptionKwh: 400, systemSizeKw: 6 }).result.offers[0];
  const schedule = domain.amortize(offer);
  assert.equal(schedule.rows.length, 60);
  assert.equal(schedule.rows.at(-1)?.balanceCents, 0);
});

test("check reports the same field errors evaluate would throw, without throwing", () => {
  const service = new QuoteDomainService();
  const raw = { fullName: "Alex", email: "alex@example.com", address: "", monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 7200 };
  assert.deepEqual(service.check(raw), {
    address: "Enter the installation address.",
    downPayment: "Down payment must be less than the system price.",
  });
  assert.throws(() => service.evaluate(raw));
  assert.deepEqual(service.check({ ...raw, address: "Berlin", downPayment: 0 }), {});
});
