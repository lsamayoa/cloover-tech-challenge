import { randomUUID } from "node:crypto";
import type { ClockPort, LoggerPort } from "./ports";
import type { QuoteRepository, UserAccount, UserRepository } from "./model";
import { ApplicationError } from "./errors";
import type { Quote } from "@/domain/quote/model";
import type { QuoteDomainService } from "@/domain/quote/service";
import { QUOTES_PAGE_SIZE, pageMetadata } from "./pagination";

export class QuoteService {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly users: UserRepository,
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
    const needle = query.trim().toLowerCase();
    const ownerIds = needle ? await this.users.findIdsMatchingOwner(needle) : undefined;
    const result = await this.quotes.pageAll(page, QUOTES_PAGE_SIZE, ownerIds);
    const owners = new Map((await this.users.findByIds([...new Set(result.items.map(q => q.ownerId))])).map(owner => [owner.id, owner]));
    return { quotes: result.items.map(quote => ({ quote, owner: owners.get(quote.ownerId)! })), pagination: pageMetadata(page, result.total) };
  }
}
