import type { Offer } from "./model";
import { amortizeOffer } from "./amortization";
import { calculateQuote } from "./pricing";
import { parseQuoteInputs, parseQuoteRequest, quoteRequestFieldErrors } from "./validation";

export class QuoteDomainService {
  preview(raw: unknown) {
    const inputs = parseQuoteInputs(raw);
    return { inputs, result: calculateQuote(inputs) };
  }

  evaluate(raw: unknown) {
    const parsed = parseQuoteRequest(raw);
    return { ...parsed, ...calculateQuote(parsed.inputs) };
  }

  /** The errors `evaluate` would raise, keyed by field; empty when the request is valid. */
  check(raw: unknown) { return quoteRequestFieldErrors(raw); }

  amortize(offer: Offer) { return amortizeOffer(offer); }
}

export const quoteDomainService = new QuoteDomainService();
