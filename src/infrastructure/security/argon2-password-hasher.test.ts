import assert from "node:assert/strict";
import test from "node:test";
import { argon2PasswordHasher } from "./argon2-password-hasher";

test("Argon2id hashes are salted and verify only the original password", async () => {
  const hash = await argon2PasswordHasher.hash("a-long-test-password");
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(hash.includes("a-long-test-password"), false);
  assert.notEqual(await argon2PasswordHasher.hash("a-long-test-password"), hash, "each hash gets its own salt");
  assert.equal(await argon2PasswordHasher.verify(hash, "a-long-test-password"), true);
  assert.equal(await argon2PasswordHasher.verify(hash, "a-long-test-passworD"), false);
  assert.equal(await argon2PasswordHasher.verify(hash, ""), false);
});
