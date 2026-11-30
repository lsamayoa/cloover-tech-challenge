import { randomUUID } from "node:crypto";
import type { ClockPort, LoggerPort } from "./ports";
import type { QuoteRepository, UserAccount, UserRepository } from "./model";
import { ApplicationError } from "./errors";
import type { Quote } from "@/domain/quote/model";
import { calculateQuote } from "@/domain/quote/pricing";
import { parseQuoteRequest, ValidationError } from "@/domain/quote/validation";

export class QuoteService {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly users: UserRepository,
    private readonly clock: ClockPort,
    private readonly logger: LoggerPort,
  ) {}

  async create(owner: UserAccount, raw: unknown): Promise<Quote> {
    let parsed: ReturnType<typeof parseQuoteRequest>;
    try { parsed = parseQuoteRequest(raw); }
    catch (error) {
      if (error instanceof ValidationError) throw new ApplicationError(422, "VALIDATION_ERROR", error.message, error.fieldErrors);
      throw error;
    }
    const quote: Quote = { id: randomUUID(), ownerId: owner.id, ...parsed, ...calculateQuote(parsed.inputs), createdAt: this.clock.now() };
    await this.quotes.save(quote);
    this.logger.info("quote.created", { userId: owner.id, quoteId: quote.id });
    return quote;
  }

  async detail(user: UserAccount, id: string): Promise<Quote> {
    const quote = await this.quotes.findById(id);
    if (!quote || (user.role !== "admin" && quote.ownerId !== user.id)) throw new ApplicationError(404, "NOT_FOUND", "Quote not found.");
    return quote;
  }

  listOwn(user: UserAccount): Promise<Quote[]> { return this.quotes.listByOwner(user.id); }

  async listAdmin(user: UserAccount, query: string): Promise<Array<{ quote: Quote; owner: UserAccount }>> {
    if (user.role !== "admin") throw new ApplicationError(403, "FORBIDDEN", "Admin access required.");
    const quotes = await this.quotes.listAll();
    const owners = new Map((await this.users.findByIds([...new Set(quotes.map(q => q.ownerId))])).map(owner => [owner.id, owner]));
    const needle = query.trim().toLowerCase();
    return quotes.flatMap(quote => {
      const owner = owners.get(quote.ownerId);
      return owner && (!needle || owner.fullName.toLowerCase().includes(needle) || owner.email.includes(needle)) ? [{ quote, owner }] : [];
    });
  }
}
