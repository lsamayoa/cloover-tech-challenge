export const QUOTE_FORM_FIELDS = ["fullName", "email", "address", "monthlyConsumptionKwh", "systemSizeKw", "downPayment"] as const;
export type QuoteFormField = (typeof QUOTE_FORM_FIELDS)[number];

/**
 * Turns the New quote form's text fields into the JSON request body the quote schemas expect. The browser preview
 * and the Server Action both use it, so they cannot disagree. An empty number is missing, except the optional down
 * payment, which is zero; any other text becomes a number, and the schema rejects NaN.
 */
export function quoteRequestFromForm(values: Partial<Record<QuoteFormField, unknown>>) {
  const text = (name: QuoteFormField) => typeof values[name] === "string" ? values[name] : "";
  const number = (name: QuoteFormField, empty: number | null) => text(name).trim() === "" ? empty : Number(text(name));
  return {
    fullName: text("fullName"),
    email: text("email"),
    address: text("address"),
    monthlyConsumptionKwh: number("monthlyConsumptionKwh", null),
    systemSizeKw: number("systemSizeKw", null),
    downPayment: number("downPayment", 0),
  };
}
