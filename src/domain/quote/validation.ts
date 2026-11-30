import { z } from "zod";
import type { QuoteContact, QuoteInputs } from "./model";

const twoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) <= 1e-8;
const inputFields = {
  monthlyConsumptionKwh: z.number().finite().int().min(0).max(10000),
  systemSizeKw: z.number().finite().min(0.1).max(30).refine(twoDecimals, "Enter 0.1 to 30 kW with at most two decimals."),
  downPayment: z.number().finite().nonnegative().refine(twoDecimals, "Enter a nonnegative amount with at most two decimals.").default(0),
};
const contactFields = {
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().toLowerCase().pipe(z.email().max(320)),
  address: z.string().trim().min(1).max(500),
};
type ValidatedInputs = z.infer<z.ZodObject<typeof inputFields>>;
const belowSystemPrice = (value: ValidatedInputs) => Math.round(value.downPayment * 100) < Math.round(value.systemSizeKw * 100) * 1200;
const inputError = { path: ["downPayment"], message: "Down payment must be less than the system price." };
const toInputs = (value: ValidatedInputs): QuoteInputs => ({
  monthlyConsumptionKwh: value.monthlyConsumptionKwh,
  systemSizeHundredthsKw: Math.round(value.systemSizeKw * 100),
  downPaymentCents: Math.round(value.downPayment * 100),
});

const inputSchema = z.object(inputFields).refine(belowSystemPrice, inputError).transform(toInputs);
export const quoteRequestSchema = z.object({ ...inputFields, ...contactFields })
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
