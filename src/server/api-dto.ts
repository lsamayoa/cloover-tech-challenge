import "server-only";
import type { UserAccount } from "@/domain/auth/model";
import type { Offer, Quote } from "@/domain/quote/model";

export const publicUser = (user: UserAccount) => ({ id: user.id, fullName: user.fullName, email: user.email, role: user.role });

/** EUR with two decimals. Storage and pricing stay in integer cents; only the JSON edge uses decimal euros. */
const euros = (cents: number) => cents / 100;

/** The brief's offer shape: `apr` is a percentage (6.9 = 6.9%) and amounts are EUR. */
const offerDto = (offer: Offer) => ({
  termYears: offer.termYears,
  apr: offer.aprBasisPoints / 100,
  principalUsed: euros(offer.principalCents),
  monthlyPayment: euros(offer.monthlyPaymentCents),
});

export const quoteDto = (quote: Quote) => ({
  id: quote.id,
  createdAt: quote.createdAt.toISOString(),
  contact: quote.contact,
  inputs: {
    monthlyConsumptionKwh: quote.inputs.monthlyConsumptionKwh,
    systemSizeKw: quote.inputs.systemSizeHundredthsKw / 100,
    downPayment: euros(quote.inputs.downPaymentCents),
  },
  result: { currency: "EUR", systemPrice: euros(quote.systemPriceCents), principal: euros(quote.principalCents), riskBand: quote.riskBand },
  offers: quote.offers.map(offerDto),
});

export const quoteSummaryDto = (quote: Quote) => ({
  id: quote.id,
  createdAt: quote.createdAt.toISOString(),
  systemSizeKw: quote.inputs.systemSizeHundredthsKw / 100,
  systemPrice: euros(quote.systemPriceCents),
  riskBand: quote.riskBand,
});
