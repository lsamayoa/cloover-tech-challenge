import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { parseQuoteInputs, parseQuoteRequest } from "./validation";

const request = { fullName: "  Alex Rivera ", email: " ALEX@Example.com ", address: "  Hauptstr. 1, Berlin  ", monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 0 };
const fieldErrors = (raw: unknown) => {
  try {
    parseQuoteRequest(raw);
  } catch (error) {
    assert.ok(error instanceof z.ZodError);
    return z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
  }
  assert.fail("expected a validation error");
};

test("contact details are trimmed and the email lowercased", () => {
  assert.deepEqual(parseQuoteRequest(request).contact, { fullName: "Alex Rivera", email: "alex@example.com", address: "Hauptstr. 1, Berlin" });
});

test("each contact field reports its own error", () => {
  const errors = fieldErrors({ ...request, fullName: " ", email: "nope", address: "" });
  assert.deepEqual(Object.keys(errors).sort(), ["address", "email", "fullName"]);
  assert.ok(fieldErrors({ ...request, fullName: "x".repeat(201) }).fullName);
  assert.ok(fieldErrors({ ...request, address: "x".repeat(501) }).address);
  assert.equal(parseQuoteRequest({ ...request, address: "x".repeat(500) }).contact.address.length, 500);
});

test("numeric fields must be finite JSON numbers, not strings", () => {
  for (const [field, value] of [
    ["monthlyConsumptionKwh", "400"], ["systemSizeKw", "6"], ["downPayment", "0"],
    ["monthlyConsumptionKwh", Number.NaN], ["systemSizeKw", Number.POSITIVE_INFINITY], ["downPayment", -0.01],
    ["monthlyConsumptionKwh", null], ["systemSizeKw", undefined],
  ] as const) {
    assert.ok(fieldErrors({ ...request, [field]: value })[field], `${field}=${String(value)}`);
  }
});

test("two-decimal amounts survive binary floating point", () => {
  assert.equal(parseQuoteInputs({ monthlyConsumptionKwh: 0, systemSizeKw: 0.29, downPayment: 0 }).systemSizeHundredthsKw, 29);
  assert.equal(parseQuoteInputs({ monthlyConsumptionKwh: 0, systemSizeKw: 1.15, downPayment: 0.1 + 0.2 }).downPaymentCents, 30);
  assert.equal(parseQuoteInputs({ monthlyConsumptionKwh: 0, systemSizeKw: 6, downPayment: 1234.56 }).downPaymentCents, 123456);
});

test("the down payment must stay at least one cent below the system price", () => {
  assert.equal(parseQuoteInputs({ monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 7199.99 }).downPaymentCents, 719999);
  const errors = fieldErrors({ ...request, downPayment: 7200 });
  assert.deepEqual(errors, { downPayment: ["Down payment must be less than the system price."] });
  assert.deepEqual(fieldErrors({ ...request, systemSizeKw: 6.123 }).systemSizeKw, ["Enter 0.1 to 30 kW with at most two decimals."]);
  assert.deepEqual(fieldErrors({ ...request, downPayment: 1.005 }).downPayment, ["Enter a nonnegative amount with at most two decimals."]);
});

test("the input-only schema ignores contact fields", () => {
  assert.deepEqual(parseQuoteInputs({ monthlyConsumptionKwh: 250, systemSizeKw: 30 }), { monthlyConsumptionKwh: 250, systemSizeHundredthsKw: 3000, downPaymentCents: 0 });
  assert.throws(() => parseQuoteRequest({ monthlyConsumptionKwh: 250, systemSizeKw: 30 }), z.ZodError, "a request needs contact details");
});
