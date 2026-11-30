import "server-only";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { MikroORM } from "@mikro-orm/sqlite";
import config from "../../mikro-orm.config";
import type { ClockPort, LoggerPort } from "@/domain/shared/ports";
import { serverLogger } from "@/infrastructure/logging/server-logger";
import { argon2PasswordHasher } from "@/infrastructure/security/argon2-password-hasher";
import { memoryAttemptLimiter } from "@/infrastructure/security/memory-attempt-limiter";
import { MikroSessionRepository, MikroUserRepository } from "@/domain/auth/repositories";
import { MikroQuoteRepository } from "@/domain/quote/repositories";
import { AuthService } from "@/domain/auth/auth-service";
import { QuoteService } from "@/domain/quote/quote-service";
import { quoteDomainService } from "@/domain/quote/service";
import { authDomainService } from "@/domain/auth/service";
import type { IdentityProviderPort } from "@/domain/auth/identity-provider";
import { keycloakIdentityProvider, keycloakSettingsFromEnv } from "@/domain/auth/keycloak-identity-provider";

export type Scope = {
  em: MikroORM["em"];
  logger: LoggerPort;
  auth: AuthService;
  quotes: QuoteService;
  /** Null when Keycloak is not configured; the app is then email/password only. */
  identity: IdentityProviderPort | null;
};

const globalState = globalThis as typeof globalThis & {
  greenquoteOrm?: Promise<MikroORM>;
  greenquoteIdentityProvider?: IdentityProviderPort | null;
};
const systemClock: ClockPort = { now: () => new Date() };
/** Ten failed password logins per account in fifteen minutes, then a wait until the window ends. */
const loginAttempts = memoryAttemptLimiter({ maxFailures: 10, windowMs: 15 * 60 * 1000 });

export async function getOrm(): Promise<MikroORM> {
  if (!globalState.greenquoteOrm) {
    globalState.greenquoteOrm = (async () => {
      await mkdir(dirname(config.dbName ?? "./data/greenquote.sqlite"), { recursive: true });
      return MikroORM.init(config);
    })().catch((error) => {
      globalState.greenquoteOrm = undefined;
      throw error;
    });
  }
  return globalState.greenquoteOrm;
}

/** The Keycloak provider from `KEYCLOAK_*` variables, built once per process; null when they are unset. */
export function identityProvider(): IdentityProviderPort | null {
  if (globalState.greenquoteIdentityProvider === undefined) {
    const settings = keycloakSettingsFromEnv();
    globalState.greenquoteIdentityProvider = settings ? keycloakIdentityProvider(settings) : null;
  }
  return globalState.greenquoteIdentityProvider;
}

/** Lets integration tests drive Keycloak sign-in through a stub instead of a running Keycloak. */
export function replaceIdentityProvider(provider: IdentityProviderPort | null): void {
  globalState.greenquoteIdentityProvider = provider;
}

export async function createScope(requestId: string): Promise<Scope> {
  const orm = await getOrm();
  const em = orm.em.fork();
  const logger = serverLogger({ requestId });
  const users = new MikroUserRepository(em);
  const sessions = new MikroSessionRepository(em);
  const quotes = new MikroQuoteRepository(em);
  return {
    em,
    logger,
    auth: new AuthService(users, sessions, authDomainService, argon2PasswordHasher, loginAttempts, systemClock, logger),
    quotes: new QuoteService(quotes, quoteDomainService, systemClock, logger),
    identity: identityProvider(),
  };
}
