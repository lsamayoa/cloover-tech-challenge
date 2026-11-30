import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { MikroORM } from "@mikro-orm/sqlite";
import config from "../../mikro-orm.config";
import type { ClockPort, LoggerPort, PasswordHasherPort } from "@/application/ports";
import { serverLogger } from "@/infrastructure/logging/server-logger";
import { argon2PasswordHasher } from "@/infrastructure/security/argon2-password-hasher";

type Scope = {
  em: MikroORM["em"];
  logger: LoggerPort;
  clock: ClockPort;
  passwordHasher: PasswordHasherPort;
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
  return {
    em: orm.em.fork(),
    logger: serverLogger({ requestId }),
    clock: { now: () => new Date() },
    passwordHasher: argon2PasswordHasher,
  };
}
