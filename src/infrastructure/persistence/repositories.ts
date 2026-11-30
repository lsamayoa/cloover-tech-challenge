import type { MikroORM } from "@mikro-orm/sqlite";
import type { QuoteRepository, SessionRecord, SessionRepository, UserAccount, UserRepository } from "@/application/model";
import type { Offer, Quote } from "@/domain/quote/model";
import { QuoteSchema, SessionSchema, UserSchema } from "./entities";

type EntityManager = MikroORM["em"];

const toUser = (row: InstanceType<typeof UserSchema.class>): UserAccount => ({
  id: row.id, fullName: row.fullName, email: row.email, passwordHash: row.passwordHash,
  role: row.role as UserAccount["role"], createdAt: row.createdAt,
});
const toSession = (row: InstanceType<typeof SessionSchema.class>): SessionRecord => ({
  id: row.id, userId: row.userId, tokenHash: row.tokenHash, expiresAt: row.expiresAt, createdAt: row.createdAt,
});
const toQuote = (row: InstanceType<typeof QuoteSchema.class>): Quote => ({
  id: row.id, ownerId: row.ownerId,
  contact: { fullName: row.contactName, email: row.contactEmail, address: row.contactAddress },
  inputs: { monthlyConsumptionKwh: row.monthlyConsumptionKwh, systemSizeHundredthsKw: row.systemSizeHundredthsKw, downPaymentCents: row.downPaymentCents },
  systemPriceCents: row.systemPriceCents, principalCents: row.principalCents, riskBand: row.riskBand as Quote["riskBand"],
  offers: row.offers as [Offer, Offer, Offer], createdAt: row.createdAt,
});

export class MikroUserRepository implements UserRepository {
  constructor(private readonly em: EntityManager) {}
  async findByEmail(email: string) { const row = await this.em.findOne(UserSchema.class, { email }); return row ? toUser(row) : null; }
  async findById(id: string) { const row = await this.em.findOne(UserSchema.class, { id }); return row ? toUser(row) : null; }
  async findByIds(ids: string[]) { return ids.length ? (await this.em.find(UserSchema.class, { id: { $in: ids } })).map(toUser) : []; }
  async findIdsMatchingOwner(query: string) {
    const rows = await this.em.getConnection().execute<{ id: string }[]>(
      'select "id" from "user_account" where instr(lower("full_name"), ?) > 0 or instr(lower("email"), ?) > 0',
      [query, query],
    );
    return rows.map(row => row.id);
  }
  async save(user: UserAccount) {
    this.em.create(UserSchema.class, user);
    await this.em.flush();
  }
}

export class MikroSessionRepository implements SessionRepository {
  constructor(private readonly em: EntityManager) {}
  async findByHash(tokenHash: string) { const row = await this.em.findOne(SessionSchema.class, { tokenHash }); return row ? toSession(row) : null; }
  async save(session: SessionRecord) { this.em.create(SessionSchema.class, session); await this.em.flush(); }
  async deleteByHash(tokenHash: string) { await this.em.nativeDelete(SessionSchema.class, { tokenHash }); }
}

export class MikroQuoteRepository implements QuoteRepository {
  constructor(private readonly em: EntityManager) {}
  async save(quote: Quote) {
    this.em.create(QuoteSchema.class, {
      id: quote.id, ownerId: quote.ownerId,
      contactName: quote.contact.fullName, contactEmail: quote.contact.email, contactAddress: quote.contact.address,
      monthlyConsumptionKwh: quote.inputs.monthlyConsumptionKwh, systemSizeHundredthsKw: quote.inputs.systemSizeHundredthsKw,
      downPaymentCents: quote.inputs.downPaymentCents, systemPriceCents: quote.systemPriceCents,
      principalCents: quote.principalCents, riskBand: quote.riskBand, offers: quote.offers, createdAt: quote.createdAt,
    });
    await this.em.flush();
  }
  async findById(id: string) { const row = await this.em.findOne(QuoteSchema.class, { id }); return row ? toQuote(row) : null; }
  async pageByOwner(ownerId: string, page: number, pageSize: number) {
    const [rows, total] = await this.em.findAndCount(QuoteSchema.class, { ownerId }, {
      limit: pageSize, offset: (page - 1) * pageSize, orderBy: { createdAt: "DESC", id: "DESC" },
    });
    return { items: rows.map(toQuote), total };
  }
  async pageAll(page: number, pageSize: number, ownerIds?: string[]) {
    if (ownerIds?.length === 0) return { items: [], total: 0 };
    const [rows, total] = await this.em.findAndCount(QuoteSchema.class, ownerIds ? { ownerId: { $in: ownerIds } } : {}, {
      limit: pageSize, offset: (page - 1) * pageSize, orderBy: { createdAt: "DESC", id: "DESC" },
    });
    return { items: rows.map(toQuote), total };
  }
}
