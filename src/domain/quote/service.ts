import type { Offer } from "./model";
import { amortizeOffer } from "./amortization";
import { calculateQuote } from "./pricing";
import { parseQuoteInputs, parseQuoteRequest } from "./validation";

export class QuoteDomainService {
  preview(raw: unknown) {
    const inputs = parseQuoteInputs(raw);
    return { inputs, result: calculateQuote(inputs) };
  }

  evaluate(raw: unknown) {
    const parsed = parseQuoteRequest(raw);
    return { ...parsed, ...calculateQuote(parsed.inputs) };
  }

  amortize(offer: Offer) { return amortizeOffer(offer); }
}

export const quoteDomainService = new QuoteDomainService();
