import type { Offer } from "./model";

export type PaymentRow = {
  month: number;
  paymentCents: number;
  principalCents: number;
  interestCents: number;
  balanceCents: number;
};

export type AmortizationSchedule = {
  rows: PaymentRow[];
  totalPaidCents: number;
  totalInterestCents: number;
};

export function amortizeOffer(offer: Offer): AmortizationSchedule {
  const rows: PaymentRow[] = [];
  const monthlyRate = offer.aprBasisPoints / 10000 / 12;
  const lastMonth = offer.termYears * 12;
  let balanceCents = offer.principalCents;
  let totalPaidCents = 0;
  let totalInterestCents = 0;

  for (let month = 1; month <= lastMonth && balanceCents > 0; month++) {
    const interestCents = Math.round(balanceCents * monthlyRate);
    const amountDueCents = balanceCents + interestCents;
    const paymentCents = month === lastMonth
      ? amountDueCents
      : Math.min(offer.monthlyPaymentCents, amountDueCents);
    const principalCents = paymentCents - interestCents;
    balanceCents -= principalCents;
    totalPaidCents += paymentCents;
    totalInterestCents += interestCents;
    rows.push({ month, paymentCents, principalCents, interestCents, balanceCents });
  }

  return { rows, totalPaidCents, totalInterestCents };
}
