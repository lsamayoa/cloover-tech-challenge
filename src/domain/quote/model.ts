export type RiskBand = "A" | "B" | "C";

export type QuoteContact = {
  fullName: string;
  email: string;
  address: string;
};

export type QuoteInputs = {
  monthlyConsumptionKwh: number;
  systemSizeHundredthsKw: number;
  downPaymentCents: number;
};

export type Offer = {
  termYears: 5 | 10 | 15;
  aprBasisPoints: number;
  principalCents: number;
  monthlyPaymentCents: number;
};

export type Quote = {
  id: string;
  ownerId: string;
  contact: QuoteContact;
  inputs: QuoteInputs;
  systemPriceCents: number;
  principalCents: number;
  riskBand: RiskBand;
  offers: readonly [Offer, Offer, Offer];
  createdAt: Date;
};
