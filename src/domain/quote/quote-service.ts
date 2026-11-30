import { randomUUID } from "node:crypto";
import type { ClockPort, LoggerPort } from "../shared/ports";
import type { UserAccount } from "../auth/model";
import { ApplicationError } from "../shared/errors";
import type { Quote, QuoteRepository } from "./model";
import type { QuoteDomainService } from "./service";
import { QUOTES_PAGE_SIZE, pageMetadata } from "../shared/pagination";

export class QuoteService {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly domain: QuoteDomainService,
    private readonly clock: ClockPort,
    private readonly logger: LoggerPort,
  ) {}

  async create(owner: UserAccount, raw: unknown): Promise<Quote> {
    const quote: Quote = { id: randomUUID(), ownerId: owner.id, ...this.domain.evaluate(raw), createdAt: this.clock.now() };
    await this.quotes.save(quote);
    this.logger.info("quote.created", { userId: owner.id, quoteId: quote.id });
    return quote;
  }

  async detail(user: UserAccount, id: string): Promise<Quote> {
    const quote = await this.quotes.findById(id);
    if (!quote || (user.role !== "admin" && quote.ownerId !== user.id)) throw new ApplicationError(404, "NOT_FOUND", "Quote not found.");
    return quote;
  }

  async listOwn(user: UserAccount, page: number) {
    const result = await this.quotes.pageByOwner(user.id, page, QUOTES_PAGE_SIZE);
    return { quotes: result.items, pagination: pageMetadata(page, result.total) };
  }

  async listAdmin(user: UserAccount, query: string, page: number) {
    if (user.role !== "admin") throw new ApplicationError(403, "FORBIDDEN", "Admin access required.");
    const ownerQuery = query.trim().toLowerCase() || undefined;
    const result = await this.quotes.pageWithOwners(page, QUOTES_PAGE_SIZE, ownerQuery);
    return { quotes: result.items, pagination: pageMetadata(page, result.total) };
  }
}
