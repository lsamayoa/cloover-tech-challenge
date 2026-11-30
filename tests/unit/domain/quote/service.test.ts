import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { z } from "zod";
import { calculateQuote } from "@/domain/quote/pricing";
import { QuoteDomainService } from "@/domain/quote/service";

/** QuoteDomainService only composes validation, pricing, and amortization; those have their own tests. */
const domain = new QuoteDomainService();
const numbers = { monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 };
const contact = { fullName: "Alex", email: "alex@example.com", address: "Berlin" };

describe("QuoteDomainService", () => {
  test("preview validates the numbers alone and prices them", () => {
    const preview = domain.preview(numbers);
    assert.deepEqual(preview.inputs, { monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 120000 });
    assert.deepEqual(preview.result, calculateQuote(preview.inputs));
  });

  test("evaluate also needs contact details and returns the same pricing", () => {
    const evaluated = domain.evaluate({ ...contact, ...numbers });
    const { inputs, result } = domain.preview(numbers);
    assert.deepEqual(evaluated, { contact, inputs, ...result });
    assert.throws(() => domain.evaluate(numbers), z.ZodError);
  });

  test("check reports the field errors evaluate would throw, without throwing", () => {
    const raw = { ...contact, address: "", ...numbers, downPayment: 7200 };
    assert.deepEqual(domain.check(raw), {
      address: "Enter the installation address.",
      downPayment: "Down payment must be less than the system price.",
    });
    assert.throws(() => domain.evaluate(raw));
    assert.deepEqual(domain.check({ ...contact, ...numbers }), {});
  });

  test("amortize returns the schedule for an offer", () => {
    const schedule = domain.amortize(domain.preview(numbers).result.offers[0]);
    assert.equal(schedule.rows.length, 60);
    assert.equal(schedule.rows.at(-1)?.balanceCents, 0);
  });
});
