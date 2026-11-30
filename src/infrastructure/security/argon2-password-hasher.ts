import "server-only";
import argon2 from "argon2";
import type { PasswordHasherPort } from "@/domain/shared/ports";

export const argon2PasswordHasher: PasswordHasherPort = {
  hash(password) {
    return argon2.hash(password, { type: argon2.argon2id });
  },
  verify(hash, password) {
    return argon2.verify(hash, password);
  },
};
