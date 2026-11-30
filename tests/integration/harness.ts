import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MikroORM } from "@mikro-orm/sqlite";

/**
 * Shared set-up for database-backed tests.
 *
 * The app caches its MikroORM instance and login limiter per process, and reads DATABASE_URL when the composition
 * root first loads. Node's test runner gives each test file its own process, so each file opens exactly one
 * disposable database here, before anything imports the app. A second call in the same file is a mistake and throws.
 */
let opened = false;

export type TestDatabase = { orm: MikroORM; close: () => Promise<void> };

export async function openTestDatabase(label: string, { migrate = true } = {}): Promise<TestDatabase> {
  assert.equal(opened, false, "open one test database per file: the app caches its ORM per process");
  opened = true;
  const directory = await mkdtemp(join(tmpdir(), `greenquote-${label}-`));
  process.env.DATABASE_URL = join(directory, "test.sqlite");
  process.env.LOG_LEVEL = "silent";
  const { getOrm } = await import("@/server/composition-root");
  const orm = await getOrm();
  assert.equal(orm.config.get("dbName"), process.env.DATABASE_URL, "the app loaded its config before the test database was set; import app modules dynamically");
  if (migrate) await orm.migrator.up();
  return {
    orm,
    close: async () => {
      await orm.close(true);
      await rm(directory, { recursive: true, force: true });
    },
  };
}

export type RequestInit = {
  method?: string;
  /** Sent as JSON with `Content-Type: application/json`. */
  body?: unknown;
  /** Sent as is; pair with `contentType` to control the header. */
  raw?: string;
  contentType?: string | null;
  cookie?: string;
  /** Scheme and host the request appears to arrive on. */
  base?: string;
  headers?: Record<string, string>;
};

/** A `Request` as a browser or API client would send it to the route handlers. */
export function request(path: string, init: RequestInit = {}): Request {
  const body = init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  const contentType = init.contentType === undefined ? (body === undefined ? null : "application/json") : init.contentType;
  return new Request(`${init.base ?? "http://localhost:3000"}${path}`, {
    method: init.method ?? (body === undefined ? "GET" : "POST"),
    headers: { ...(contentType ? { "Content-Type": contentType } : {}), ...(init.cookie ? { cookie: init.cookie } : {}), ...init.headers },
    ...(body === undefined ? {} : { body }),
  });
}

export const PASSWORD = "a-long-test-password";

/** A fresh, unique email, so tests in one file do not share accounts or login-limiter counters. */
export const uniqueEmail = (label: string) => `${label.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`;

export const QUOTE_INPUT = { fullName: "Quote Contact", email: "contact@example.com", address: "Berlin", monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200 };

/** The `name=value` part of a Set-Cookie header, ready to send back. */
export const cookiePair = (response: Response, name: string) =>
  response.headers.getSetCookie().find(cookie => cookie.startsWith(`${name}=`))?.split(";")[0];

/** Opens a test database and loads the route handlers against it, with helpers for the common steps. */
export async function startTestApp(label: string) {
  const database = await openTestDatabase(label);
  const { createScope } = await import("@/server/composition-root");
  const { UserSchema } = await import("@/domain/auth/entities");
  const routes = {
    health: (await import("@/app/api/health/route")).GET,
    openapi: (await import("@/app/api/openapi/route")).GET,
    register: (await import("@/app/api/auth/register/route")).POST,
    login: (await import("@/app/api/auth/login/route")).POST,
    logout: (await import("@/app/api/auth/logout/route")).POST,
    me: (await import("@/app/api/auth/me/route")).GET,
    quotes: await import("@/app/api/quotes/route"),
    detail: (await import("@/app/api/quotes/[id]/route")).GET,
    adminQuotes: (await import("@/app/api/admin/quotes/route")).GET,
    keycloakStart: (await import("@/app/api/auth/keycloak/start/route")).GET,
    keycloakCallback: (await import("@/app/api/auth/keycloak/callback/route")).GET,
  };

  async function register(fullName: string, email: string, password = PASSWORD) {
    const response = await routes.register(request("/api/auth/register", { body: { fullName, email, password } }));
    assert.equal(response.status, 201, await response.clone().text());
    return (await response.json()).user as { id: string; email: string };
  }

  /** Signs in with a password and returns the session cookie pair. */
  async function signIn(email: string, password = PASSWORD) {
    const response = await routes.login(request("/api/auth/login", { body: { email, password } }));
    assert.equal(response.status, 200, await response.clone().text());
    const cookie = cookiePair(response, "gq_session");
    assert.ok(cookie);
    return cookie;
  }

  /** Registers a new User and returns their email and session cookie. */
  async function newUser(label: string, fullName = `${label} Tester`) {
    const email = uniqueEmail(label);
    const user = await register(fullName, email);
    return { ...user, fullName, cookie: await signIn(email) };
  }

  /** Registers a new User, promotes them to Admin in the database, and signs them in. */
  async function newAdmin(label = "Admin") {
    const email = uniqueEmail(label);
    await register(`${label} Tester`, email);
    await database.orm.em.fork().nativeUpdate(UserSchema.class, { email }, { role: "admin" });
    return { email, cookie: await signIn(email) };
  }

  async function createQuote(cookie: string, input: Record<string, unknown> = {}) {
    const response = await routes.quotes.POST(request("/api/quotes", { body: { ...QUOTE_INPUT, ...input }, cookie }));
    assert.equal(response.status, 201, await response.clone().text());
    return (await response.json()).quote as { id: string };
  }

  const quoteDetail = (id: string, cookie?: string) =>
    routes.detail(request(`/api/quotes/${id}`, { cookie }), { params: Promise.resolve({ id }) });

  return { ...database, routes, createScope, register, signIn, newUser, newAdmin, createQuote, quoteDetail };
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>;
