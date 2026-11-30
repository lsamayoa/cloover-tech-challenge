import type { Offer, QuoteInputs, RiskBand } from "./model";

export type QuoteCalculation = {
  systemPriceCents: number;
  principalCents: number;
  riskBand: RiskBand;
  offers: [Offer, Offer, Offer];
};

export function calculateQuote(inputs: QuoteInputs): QuoteCalculation {
  const systemPriceCents = inputs.systemSizeHundredthsKw * 1200;
  const principalCents = systemPriceCents - inputs.downPaymentCents;
  if (!Number.isSafeInteger(systemPriceCents) || !Number.isSafeInteger(principalCents) || principalCents <= 0) {
    throw new Error("Invalid quote principal");
  }

  const riskBand: RiskBand = inputs.monthlyConsumptionKwh >= 400 && inputs.systemSizeHundredthsKw <= 600
    ? "A"
    : inputs.monthlyConsumptionKwh >= 250 ? "B" : "C";
  const aprBasisPoints = { A: 690, B: 890, C: 1190 }[riskBand];
  const offer = (termYears: 5 | 10 | 15): Offer => {
    const r = (aprBasisPoints / 10000) / 12;
    const n = termYears * 12;
    return {
      termYears,
      aprBasisPoints,
      principalCents,
      monthlyPaymentCents: Math.round(principalCents * r / (1 - (1 + r) ** -n)),
    };
  };
  return { systemPriceCents, principalCents, riskBand, offers: [offer(5), offer(10), offer(15)] };
}
