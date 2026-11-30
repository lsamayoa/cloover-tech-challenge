import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { z } from "zod";
import { parseQuoteInputs, parseQuoteRequest, quoteRequestFieldErrors } from "@/domain/quote/validation";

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

describe("numeric bounds", () => {
  const accepted: Array<[field: string, value: number]> = [
    ["monthlyConsumptionKwh", 0], ["monthlyConsumptionKwh", 10000],
    ["systemSizeKw", 0.1], ["systemSizeKw", 30],
    ["downPayment", 0], ["downPayment", 7199.99],
  ];
  const refused: Array<[field: string, value: number]> = [
    ["monthlyConsumptionKwh", -1], ["monthlyConsumptionKwh", 10001], ["monthlyConsumptionKwh", 1.5],
    ["systemSizeKw", 0.09], ["systemSizeKw", 30.01], ["systemSizeKw", 6.001],
    ["downPayment", -0.01], ["downPayment", 0.001], ["downPayment", 7200],
  ];
  for (const [field, value] of accepted) test(`accepts ${field} = ${value}`, () => assert.ok(parseQuoteRequest({ ...request, [field]: value })));
  for (const [field, value] of refused) test(`refuses ${field} = ${value}`, () => assert.ok(fieldErrors({ ...request, [field]: value })[field]));
  test("a missing down payment is zero", () => {
    assert.equal(parseQuoteRequest({ ...request, downPayment: undefined }).inputs.downPaymentCents, 0);
  });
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

test("every field error reads as guidance, not as a Zod type message", () => {
  const cases: Array<[Record<string, unknown>, string, string]> = [
    [{ ...request, fullName: "" }, "fullName", "Enter the contact's full name."],
    [{ ...request, email: "nope" }, "email", "Enter a valid email address, like name@example.com."],
    [{ ...request, address: " " }, "address", "Enter the installation address."],
    [{ ...request, monthlyConsumptionKwh: null }, "monthlyConsumptionKwh", "Enter your monthly consumption in kWh."],
    [{ ...request, monthlyConsumptionKwh: 400.5 }, "monthlyConsumptionKwh", "Enter a whole number from 0 to 10,000 kWh."],
    [{ ...request, monthlyConsumptionKwh: 10001 }, "monthlyConsumptionKwh", "Enter a whole number from 0 to 10,000 kWh."],
    [{ ...request, systemSizeKw: "6" }, "systemSizeKw", "Enter the system size in kW."],
    [{ ...request, systemSizeKw: 45 }, "systemSizeKw", "Enter 0.1 to 30 kW with at most two decimals."],
    [{ ...request, downPayment: -1 }, "downPayment", "Enter a nonnegative amount with at most two decimals."],
  ];
  for (const [raw, field, message] of cases) assert.equal(fieldErrors(raw)[field]?.[0], message, `${field}: ${JSON.stringify(raw[field])}`);
  assert.equal(quoteRequestFieldErrors({ ...request, address: "" }).address, "Enter the installation address.");
  assert.deepEqual(quoteRequestFieldErrors(request), {}, "a valid request has no errors");
});
