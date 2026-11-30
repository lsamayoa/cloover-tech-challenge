import type { QuoteContact, QuoteInputs } from "./model";

export class ValidationError extends Error {
  constructor(readonly fieldErrors: Record<string, string>) {
    super("Please review the highlighted fields.");
  }
}

export function parseQuoteRequest(raw: unknown): { contact: QuoteContact; inputs: QuoteInputs } {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const errors: Record<string, string> = {};
  const text = (key: string, max: number): string => {
    const candidate = value[key];
    if (typeof candidate !== "string" || !candidate.trim() || candidate.trim().length > max) {
      errors[key] = `Enter a value of 1 to ${max} characters.`;
      return "";
    }
    return candidate.trim();
  };
  const fullName = text("fullName", 200);
  const email = text("email", 320).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
  const address = text("address", 500);

  const consumption = value.monthlyConsumptionKwh;
  if (typeof consumption !== "number" || !Number.isInteger(consumption) || consumption < 0 || consumption > 10000) {
    errors.monthlyConsumptionKwh = "Enter a whole number from 0 to 10,000.";
  }
  const size = value.systemSizeKw;
  const sizeHundredths = typeof size === "number" && Number.isFinite(size) ? Math.round(size * 100) : NaN;
  if (typeof size !== "number" || !Number.isFinite(size) || size < 0.1 || size > 30 || Math.abs(size * 100 - sizeHundredths) > 1e-8) {
    errors.systemSizeKw = "Enter 0.1 to 30 kW with at most two decimals.";
  }
  const downPayment = value.downPayment === undefined ? 0 : value.downPayment;
  const downPaymentCents = typeof downPayment === "number" && Number.isFinite(downPayment) ? Math.round(downPayment * 100) : NaN;
  if (typeof downPayment !== "number" || !Number.isFinite(downPayment) || downPayment < 0 || Math.abs(downPayment * 100 - downPaymentCents) > 1e-8) {
    errors.downPayment = "Enter a nonnegative amount with at most two decimals.";
  } else if (!errors.systemSizeKw && downPaymentCents >= sizeHundredths * 1200) {
    errors.downPayment = "Down payment must be less than the system price.";
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return {
    contact: { fullName, email, address },
    inputs: {
      monthlyConsumptionKwh: consumption as number,
      systemSizeHundredthsKw: sizeHundredths,
      downPaymentCents,
    },
  };
}
