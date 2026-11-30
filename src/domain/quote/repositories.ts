import "server-only";
import { raw, type FilterQuery, type MikroORM } from "@mikro-orm/sqlite";
import { toUserAccount } from "../auth/repositories";
import type { OwnedQuote, Quote, QuoteRepository } from "./model";
import { QuoteSchema } from "./entities";

type EntityManager = MikroORM["em"];
type QuoteRow = InstanceType<typeof QuoteSchema.class>;

const newestFirst = { createdAt: "DESC", id: "DESC" } as const;

const toQuote = (row: QuoteRow): Quote => ({
  id: row.id, ownerId: row.owner.id,
  contact: { fullName: row.contactName, email: row.contactEmail, address: row.contactAddress },
  inputs: { monthlyConsumptionKwh: row.monthlyConsumptionKwh, systemSizeHundredthsKw: row.systemSizeHundredthsKw, downPaymentCents: row.downPaymentCents },
  systemPriceCents: row.systemPriceCents, principalCents: row.principalCents, riskBand: row.riskBand,
  offers: row.offers, createdAt: row.createdAt,
});

/**
 * Literal, case-insensitive substring match. `instr` treats `%` and `_` as plain characters,
 * which `LIKE` would not, and SQLite's `lower` matches its ASCII-only `LIKE` folding.
 */
const contains = (column: string, needle: string) =>
  ({ [raw(alias => `instr(lower(${alias}.${column}), ?)`, [needle])]: { $gt: 0 } });

export class MikroQuoteRepository implements QuoteRepository {
  constructor(private readonly em: EntityManager) {}

  async save(quote: Quote) {
    this.em.create(QuoteSchema.class, {
      id: quote.id, owner: quote.ownerId,
      contactName: quote.contact.fullName, contactEmail: quote.contact.email, contactAddress: quote.contact.address,
      monthlyConsumptionKwh: quote.inputs.monthlyConsumptionKwh, systemSizeHundredthsKw: quote.inputs.systemSizeHundredthsKw,
      downPaymentCents: quote.inputs.downPaymentCents, systemPriceCents: quote.systemPriceCents,
      principalCents: quote.principalCents, riskBand: quote.riskBand, offers: quote.offers, createdAt: quote.createdAt,
    });
    await this.em.flush();
  }

  async findById(id: string) {
    const row = await this.em.findOne(QuoteSchema.class, { id });
    return row ? toQuote(row) : null;
  }

  async pageByOwner(ownerId: string, page: number, pageSize: number) {
    const [rows, total] = await this.em.findAndCount(QuoteSchema.class, { owner: ownerId }, {
      limit: pageSize, offset: (page - 1) * pageSize, orderBy: newestFirst,
    });
    return { items: rows.map(toQuote), total };
  }

  async pageWithOwners(page: number, pageSize: number, ownerQuery?: string) {
    const where: FilterQuery<QuoteRow> = ownerQuery
      ? { owner: { $or: [contains("full_name", ownerQuery), contains("email", ownerQuery)] } }
      : {};
    const [rows, total] = await this.em.findAndCount(QuoteSchema.class, where, {
      populate: ["owner"], limit: pageSize, offset: (page - 1) * pageSize, orderBy: newestFirst,
    });
    return { items: rows.map((row): OwnedQuote => ({ quote: toQuote(row), owner: toUserAccount(row.owner) })), total };
  }
}
