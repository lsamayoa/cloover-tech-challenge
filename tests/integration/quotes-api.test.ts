import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { after, before, describe, test } from "node:test";
import { apiResponseSchemas } from "@/server/api-contract";
import { QUOTE_INPUT, request, startTestApp, type TestApp } from "./harness";

let app: TestApp;
before(async () => { app = await startTestApp("quotes-api"); });
after(() => app.close());

const errorOf = async (response: Response) => apiResponseSchemas.error.parse(await response.json()).error;
const post = (body: unknown, cookie?: string) => app.routes.quotes.POST(request("/api/quotes", { body, cookie }));
const listOwn = async (cookie: string, page?: number | string) =>
  app.routes.quotes.GET(request(`/api/quotes${page === undefined ? "" : `?page=${page}`}`, { cookie }));
const listAdmin = (cookie: string | undefined, query = "") => app.routes.adminQuotes(request(`/api/admin/quotes${query}`, { cookie }));

describe("POST /api/quotes", () => {
  test("prices, saves, and returns the brief's offer shape in EUR", async () => {
    const { cookie } = await app.newUser("Pricing");
    const response = await post({ ...QUOTE_INPUT, fullName: "Different Contact" }, cookie);
    assert.equal(response.status, 201);
    const { quote } = apiResponseSchemas.quote.parse(await response.json());
    assert.equal(quote.contact.fullName, "Different Contact", "the contact may differ from the account");
    assert.deepEqual(quote.inputs, { monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 });
    assert.deepEqual(quote.result, { currency: "EUR", systemPrice: 7200, principal: 6000, riskBand: "A" });
    assert.deepEqual(quote.offers, [
      { termYears: 5, apr: 6.9, principalUsed: 6000, monthlyPayment: 118.52 },
      { termYears: 10, apr: 6.9, principalUsed: 6000, monthlyPayment: 69.36 },
      { termYears: 15, apr: 6.9, principalUsed: 6000, monthlyPayment: 53.59 },
    ]);
  });

  test("a low consumer is band C at 11.9%", async () => {
    const { cookie } = await app.newUser("BandC");
    const { quote } = apiResponseSchemas.quote.parse(await (await post({ ...QUOTE_INPUT, monthlyConsumptionKwh: 120, systemSizeKw: 4.5, downPayment: 0 }, cookie)).json());
    assert.equal(quote.result.riskBand, "C");
    assert.deepEqual(quote.offers.map(offer => offer.apr), [11.9, 11.9, 11.9]);
  });

  test("requires a session before reading the body", async () => {
    const response = await app.routes.quotes.POST(request("/api/quotes", { raw: "not json", contentType: "application/json" }));
    assert.equal(response.status, 401);
  });

  test("names every missing field", async () => {
    const { cookie } = await app.newUser("Missing");
    const error = await errorOf(await post({}, cookie));
    assert.deepEqual(Object.keys(error.fieldErrors ?? {}).sort(), ["address", "email", "fullName", "monthlyConsumptionKwh", "systemSizeKw"]);
  });

  test("refuses a down payment that covers the whole system price", async () => {
    const { cookie } = await app.newUser("DownPayment");
    const response = await post({ ...QUOTE_INPUT, downPayment: 7200 }, cookie);
    assert.equal(response.status, 422);
    assert.equal((await errorOf(response)).fieldErrors?.downPayment, "Down payment must be less than the system price.");
  });

  test("malformed JSON is a 422", async () => {
    const { cookie } = await app.newUser("Malformed");
    const response = await app.routes.quotes.POST(request("/api/quotes", { raw: "not json", contentType: "application/json", cookie }));
    assert.equal((await errorOf(response)).code, "INVALID_JSON");
  });
});

describe("GET /api/quotes/:id", () => {
  test("the owner can read their quote", async () => {
    const owner = await app.newUser("Owner");
    const { id } = await app.createQuote(owner.cookie);
    const response = await app.quoteDetail(id, owner.cookie);
    assert.equal(response.status, 200);
    assert.equal(apiResponseSchemas.quote.parse(await response.json()).quote.id, id);
  });

  test("another User's quote is a 404, indistinguishable from a missing one", async () => {
    const owner = await app.newUser("Owner");
    const stranger = await app.newUser("Stranger");
    const { id } = await app.createQuote(owner.cookie);
    const foreign = await app.quoteDetail(id, stranger.cookie);
    const missing = await app.quoteDetail("00000000-0000-4000-8000-000000000000", stranger.cookie);
    assert.equal(foreign.status, 404);
    assert.deepEqual(await errorOf(foreign), await errorOf(missing));
  });

  test("requires a session", async () => {
    const owner = await app.newUser("Owner");
    const { id } = await app.createQuote(owner.cookie);
    assert.equal((await app.quoteDetail(id)).status, 401);
  });

  test("an Admin can read any quote", async () => {
    const owner = await app.newUser("Owner");
    const admin = await app.newAdmin();
    const { id } = await app.createQuote(owner.cookie, { fullName: "Owner's Contact" });
    const response = await app.quoteDetail(id, admin.cookie);
    assert.equal(response.status, 200);
    assert.equal(apiResponseSchemas.quote.parse(await response.json()).quote.contact.fullName, "Owner's Contact");
  });
});

describe("GET /api/quotes", () => {
  test("lists only the signed-in User's quotes, newest first", async () => {
    const alex = await app.newUser("Alex");
    const jordan = await app.newUser("Jordan");
    const first = await app.createQuote(alex.cookie);
    await sleep(5);
    const second = await app.createQuote(alex.cookie);
    await app.createQuote(jordan.cookie);
    const listed = apiResponseSchemas.quotes.parse(await (await listOwn(alex.cookie)).json());
    assert.deepEqual(listed.quotes.map(quote => quote.id), [second.id, first.id]);
  });

  test("pages ten at a time", async () => {
    const user = await app.newUser("Pager");
    for (let index = 0; index < 12; index++) await app.createQuote(user.cookie);
    const first = apiResponseSchemas.quotes.parse(await (await listOwn(user.cookie, 1)).json());
    const second = apiResponseSchemas.quotes.parse(await (await listOwn(user.cookie, 2)).json());
    assert.deepEqual(first.pagination, { page: 1, pageSize: 10, total: 12, totalPages: 2 });
    assert.equal(first.quotes.length, 10);
    assert.equal(second.quotes.length, 2);
    assert.equal(new Set([...first.quotes, ...second.quotes].map(quote => quote.id)).size, 12, "no quote appears twice");
    assert.equal(apiResponseSchemas.quotes.parse(await (await listOwn(user.cookie, 3)).json()).quotes.length, 0, "past the end is empty, not an error");
  });

  test("an invalid page number is a 422", async () => {
    const user = await app.newUser("BadPage");
    for (const page of [0, "oops"]) assert.equal((await listOwn(user.cookie, page)).status, 422, String(page));
  });

  test("requires a session", async () => {
    const response = await app.routes.quotes.GET(request("/api/quotes"));
    assert.equal(response.status, 401);
    apiResponseSchemas.error.parse(await response.json());
  });
});

describe("GET /api/admin/quotes", () => {
  test("a regular User gets 403 and a visitor 401, enforced on the server", async () => {
    const user = await app.newUser("Regular");
    assert.equal((await listAdmin(user.cookie)).status, 403);
    assert.equal((await listAdmin(undefined)).status, 401);
  });

  test("filters by the owner's name or email, trimmed and case-insensitive", async () => {
    const admin = await app.newAdmin();
    const owner = await app.newUser("Searchable", "Morgan Searchable");
    await app.createQuote(owner.cookie);
    await app.createQuote(owner.cookie);
    for (const query of ["%20%20MORGAN%20", encodeURIComponent(owner.email.toUpperCase())]) {
      const listed = apiResponseSchemas.adminQuotes.parse(await (await listAdmin(admin.cookie, `?q=${query}`)).json());
      assert.equal(listed.pagination.total, 2, query);
      assert.ok(listed.quotes.every(quote => quote.owner.email === owner.email));
    }
  });

  test("does not search the quote's contact details", async () => {
    const admin = await app.newAdmin();
    const owner = await app.newUser("ContactOwner");
    await app.createQuote(owner.cookie, { fullName: "Zebulon Contactname" });
    const listed = apiResponseSchemas.adminQuotes.parse(await (await listAdmin(admin.cookie, "?q=zebulon")).json());
    assert.equal(listed.pagination.total, 0);
  });

  test("treats % and _ as literal characters, not wildcards", async () => {
    const admin = await app.newAdmin();
    for (const query of ["%25", "_"]) {
      const listed = apiResponseSchemas.adminQuotes.parse(await (await listAdmin(admin.cookie, `?q=${query}`)).json());
      assert.equal(listed.pagination.total, 0, query);
    }
  });

  test("keeps the filter across pages", async () => {
    const admin = await app.newAdmin();
    const owner = await app.newUser("Paged", "Quinn Paged");
    for (let index = 0; index < 12; index++) await app.createQuote(owner.cookie);
    const second = apiResponseSchemas.adminQuotes.parse(await (await listAdmin(admin.cookie, "?q=quinn%20paged&page=2")).json());
    assert.deepEqual(second.pagination, { page: 2, pageSize: 10, total: 12, totalPages: 2 });
    assert.ok(second.quotes.every(quote => quote.owner.email === owner.email));
  });

  test("an invalid page number is a 422", async () => {
    const admin = await app.newAdmin();
    assert.equal((await listAdmin(admin.cookie, "?page=oops")).status, 422);
  });
});
