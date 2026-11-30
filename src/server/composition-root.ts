import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { MikroORM } from "@mikro-orm/sqlite";
import config from "../../mikro-orm.config";
import type { ClockPort, LoggerPort, PasswordHasherPort } from "@/application/ports";
import { serverLogger } from "@/infrastructure/logging/server-logger";
import { argon2PasswordHasher } from "@/infrastructure/security/argon2-password-hasher";
import { MikroQuoteRepository, MikroSessionRepository, MikroUserRepository } from "@/infrastructure/persistence/repositories";
import { AuthService } from "@/application/auth-service";
import { QuoteService } from "@/application/quote-service";

type Scope = {
  em: MikroORM["em"];
  logger: LoggerPort;
  clock: ClockPort;
  passwordHasher: PasswordHasherPort;
  auth: AuthService;
  quotes: QuoteService;
};

const globalState = globalThis as typeof globalThis & { greenquoteOrm?: Promise<MikroORM> };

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

export async function createScope(requestId: string): Promise<Scope> {
  const orm = await getOrm();
  const em = orm.em.fork();
  const logger = serverLogger({ requestId });
  const clock = { now: () => new Date() };
  const users = new MikroUserRepository(em);
  const sessions = new MikroSessionRepository(em);
  const quotes = new MikroQuoteRepository(em);
  return {
    em,
    logger,
    clock,
    passwordHasher: argon2PasswordHasher,
    auth: new AuthService(users, sessions, argon2PasswordHasher, clock, logger),
    quotes: new QuoteService(quotes, users, clock, logger),
  };
}
