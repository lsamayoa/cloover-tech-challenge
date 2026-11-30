import { z } from "zod";
import { fieldErrorsOf, type FieldErrors } from "../shared/validation";
import type { QuoteContact, QuoteInputs } from "./model";

const twoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) <= 1e-8;
// Messages are written for the person filling in the form; the API returns the same ones as field errors.
const consumptionRange = "Enter a whole number from 0 to 10,000 kWh.";
const sizeRange = "Enter 0.1 to 30 kW with at most two decimals.";
const amount = "Enter a nonnegative amount with at most two decimals.";
const inputFields = {
  monthlyConsumptionKwh: z.number({ error: "Enter your monthly consumption in kWh." })
    .int(consumptionRange).min(0, consumptionRange).max(10000, consumptionRange),
  systemSizeKw: z.number({ error: "Enter the system size in kW." }).min(0.1, sizeRange).max(30, sizeRange).refine(twoDecimals, sizeRange),
  downPayment: z.number({ error: "Enter a down payment in euros, or 0 for none." }).nonnegative(amount).refine(twoDecimals, amount).default(0),
};
const contactFields = {
  fullName: z.string({ error: "Enter the contact's full name." }).trim()
    .min(1, "Enter the contact's full name.").max(200, "Use at most 200 characters."),
  email: z.string({ error: "Enter an email address." }).trim().toLowerCase()
    .pipe(z.email("Enter a valid email address, like name@example.com.").max(320, "Use at most 320 characters.")),
  address: z.string({ error: "Enter the installation address." }).trim()
    .min(1, "Enter the installation address.").max(500, "Use at most 500 characters."),
};
const asObject = { error: "Send the quote as a JSON object." };
type ValidatedInputs = z.infer<z.ZodObject<typeof inputFields>>;
const belowSystemPrice = (value: ValidatedInputs) => Math.round(value.downPayment * 100) < Math.round(value.systemSizeKw * 100) * 1200;
const inputError = { path: ["downPayment"], message: "Down payment must be less than the system price." };
const toInputs = (value: ValidatedInputs): QuoteInputs => ({
  monthlyConsumptionKwh: value.monthlyConsumptionKwh,
  systemSizeHundredthsKw: Math.round(value.systemSizeKw * 100),
  downPaymentCents: Math.round(value.downPayment * 100),
});

const inputSchema = z.object(inputFields, asObject).refine(belowSystemPrice, inputError).transform(toInputs);
export const quoteRequestSchema = z.object({ ...inputFields, ...contactFields }, asObject)
  .refine(belowSystemPrice, inputError)
  .transform((value): { contact: QuoteContact; inputs: QuoteInputs } => ({
    contact: { fullName: value.fullName, email: value.email, address: value.address },
    inputs: toInputs(value),
  }));

export function parseQuoteInputs(raw: unknown): QuoteInputs {
  return inputSchema.parse(raw);
}

export function parseQuoteRequest(raw: unknown): { contact: QuoteContact; inputs: QuoteInputs } {
  return quoteRequestSchema.parse(raw);
}

/** Field errors for a quote request without throwing, so the browser can check a form before it is sent. */
export function quoteRequestFieldErrors(raw: unknown): FieldErrors {
  const result = quoteRequestSchema.safeParse(raw);
  return result.success ? {} : fieldErrorsOf(result.error);
}
