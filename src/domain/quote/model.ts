import type { UserAccount } from "../auth/model";

export const RISK_BANDS = ["A", "B", "C"] as const;
export type RiskBand = (typeof RISK_BANDS)[number];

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

/** The three offers saved with a Quote, ordered by term. */
export type QuoteOffers = readonly [Offer, Offer, Offer];

export type Quote = {
  id: string;
  ownerId: string;
  contact: QuoteContact;
  inputs: QuoteInputs;
  systemPriceCents: number;
  principalCents: number;
  riskBand: RiskBand;
  offers: QuoteOffers;
  createdAt: Date;
};

export type OwnedQuote = { quote: Quote; owner: UserAccount };

export interface QuoteRepository {
  save(quote: Quote): Promise<void>;
  findById(id: string): Promise<Quote | null>;
  pageByOwner(ownerId: string, page: number, pageSize: number): Promise<{ items: Quote[]; total: number }>;
  /** Pages every Quote with its owner; `ownerQuery` is a lowercase literal substring of the owner's name or email. */
  pageWithOwners(page: number, pageSize: number, ownerQuery?: string): Promise<{ items: OwnedQuote[]; total: number }>;
}
