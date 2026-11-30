import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import type { UserAccount } from "@/domain/auth/model";
import { ApplicationError } from "@/domain/shared/errors";
import type { LogFields, LoggerPort } from "@/domain/shared/ports";
import type { OwnedQuote, Quote, QuoteRepository } from "@/domain/quote/model";
import { QuoteService } from "@/domain/quote/quote-service";
import { QuoteDomainService } from "@/domain/quote/service";

class MemoryQuotes implements QuoteRepository {
  readonly rows: Quote[] = [];
  ownerPages: { ownerId: string; page: number; pageSize: number }[] = [];
  adminPages: { page: number; pageSize: number; ownerQuery?: string }[] = [];

  async save(quote: Quote) { this.rows.push(quote); }
  async findById(id: string) { return this.rows.find(quote => quote.id === id) ?? null; }
  async pageByOwner(ownerId: string, page: number, pageSize: number) {
    this.ownerPages.push({ ownerId, page, pageSize });
    const own = this.rows.filter(quote => quote.ownerId === ownerId);
    return { items: own.slice((page - 1) * pageSize, page * pageSize), total: own.length };
  }
  async pageWithOwners(page: number, pageSize: number, ownerQuery?: string) {
    this.adminPages.push({ page, pageSize, ownerQuery });
    return { items: [] as OwnedQuote[], total: 23 };
  }
}

const account = (id: string, role: UserAccount["role"] = "user"): UserAccount => ({ id, fullName: id, email: `${id}@example.com`, role, createdAt: new Date() });
const request = { fullName: " Contact Person ", email: "Contact@Example.com", address: "Berlin", monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 };

function setup() {
  const repository = new MemoryQuotes();
  const entries: { event: string; fields?: LogFields }[] = [];
  const logger: LoggerPort = { info: (event, fields) => entries.push({ event, fields }), warn: () => {}, error: () => {} };
  const now = new Date("2026-12-01T09:30:00.000Z");
  const service = new QuoteService(repository, new QuoteDomainService(), { now: () => now }, logger);
  return { service, repository, entries, now };
}

const notFound = (error: unknown) => error instanceof ApplicationError && error.status === 404 && error.code === "NOT_FOUND";

test("create saves an owned, timestamped snapshot and logs no contact details", async () => {
  const { service, repository, entries, now } = setup();
  const alex = account("alex");
  const quote = await service.create(alex, request);
  assert.match(quote.id, /^[0-9a-f-]{36}$/);
  assert.equal(quote.ownerId, "alex");
  assert.equal(quote.createdAt, now);
  assert.deepEqual(quote.contact, { fullName: "Contact Person", email: "contact@example.com", address: "Berlin" });
  assert.deepEqual(quote.inputs, { monthlyConsumptionKwh: 400, systemSizeHundredthsKw: 600, downPaymentCents: 120000 });
  assert.equal(quote.principalCents, 600000);
  assert.deepEqual(repository.rows, [quote]);
  assert.deepEqual(entries, [{ event: "quote.created", fields: { userId: "alex", quoteId: quote.id } }]);
  assert.notEqual((await service.create(alex, request)).id, quote.id);
});

test("create saves nothing when input is invalid", async () => {
  const { service, repository } = setup();
  await assert.rejects(service.create(account("alex"), { ...request, systemSizeKw: 0 }), z.ZodError);
  await assert.rejects(service.create(account("alex"), { ...request, downPayment: 7200 }), z.ZodError);
  assert.equal(repository.rows.length, 0);
});

test("detail is visible to the owner and Admins and hidden from everyone else", async () => {
  const { service } = setup();
  const quote = await service.create(account("alex"), request);
  assert.equal((await service.detail(account("alex"), quote.id)).id, quote.id);
  assert.equal((await service.detail(account("root", "admin"), quote.id)).id, quote.id);
  await assert.rejects(service.detail(account("jordan"), quote.id), notFound, "a foreign quote looks missing");
  await assert.rejects(service.detail(account("alex"), "missing-id"), notFound);
  await assert.rejects(service.detail(account("root", "admin"), "missing-id"), notFound);
});

test("listOwn asks for one bounded page of the User's own quotes", async () => {
  const { service, repository } = setup();
  for (let index = 0; index < 12; index++) await service.create(account("alex"), request);
  await service.create(account("jordan"), request);
  const second = await service.listOwn(account("alex"), 2);
  assert.deepEqual(repository.ownerPages, [{ ownerId: "alex", page: 2, pageSize: 10 }]);
  assert.equal(second.quotes.length, 2);
  assert.deepEqual(second.pagination, { page: 2, pageSize: 10, total: 12, totalPages: 2 });
});

test("listAdmin is Admin-only and normalizes the owner search", async () => {
  const { service, repository } = setup();
  await assert.rejects(service.listAdmin(account("alex"), "", 1), (error: unknown) => error instanceof ApplicationError && error.status === 403 && error.code === "FORBIDDEN");
  assert.equal(repository.adminPages.length, 0, "a non-Admin never reaches the repository");
  const admin = account("root", "admin");
  const result = await service.listAdmin(admin, "  Alex@Example.COM ", 3);
  await service.listAdmin(admin, "   ", 1);
  await service.listAdmin(admin, "", 1);
  assert.deepEqual(repository.adminPages, [
    { page: 3, pageSize: 10, ownerQuery: "alex@example.com" },
    { page: 1, pageSize: 10, ownerQuery: undefined },
    { page: 1, pageSize: 10, ownerQuery: undefined },
  ]);
  assert.deepEqual(result.pagination, { page: 3, pageSize: 10, total: 23, totalPages: 3 });
});
