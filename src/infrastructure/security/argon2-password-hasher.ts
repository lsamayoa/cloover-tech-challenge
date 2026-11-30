import "server-only";
import argon2 from "argon2";
import type { PasswordHasherPort } from "@/domain/shared/ports";

const options = { type: argon2.argon2id } as const;
/** A hash of a random value, made once per process, that `verifyWithoutHash` checks against. */
let dummyHash: Promise<string> | undefined;

export const argon2PasswordHasher: PasswordHasherPort = {
  hash(password) {
    return argon2.hash(password, options);
  },
  verify(hash, password) {
    return argon2.verify(hash, password);
  },
  async verifyWithoutHash(password) {
    dummyHash ??= argon2.hash(crypto.randomUUID(), options);
    await argon2.verify(await dummyHash, password);
    return false;
  },
};
