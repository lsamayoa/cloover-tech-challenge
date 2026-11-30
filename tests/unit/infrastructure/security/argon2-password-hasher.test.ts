import assert from "node:assert/strict";
import test from "node:test";
import { argon2PasswordHasher } from "@/infrastructure/security/argon2-password-hasher";

test("Argon2id hashes are salted and verify only the original password", async () => {
  const hash = await argon2PasswordHasher.hash("a-long-test-password");
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(hash.includes("a-long-test-password"), false);
  assert.notEqual(await argon2PasswordHasher.hash("a-long-test-password"), hash, "each hash gets its own salt");
  assert.equal(await argon2PasswordHasher.verify(hash, "a-long-test-password"), true);
  assert.equal(await argon2PasswordHasher.verify(hash, "a-long-test-passworD"), false);
  assert.equal(await argon2PasswordHasher.verify(hash, ""), false);
});

test("verifyWithoutHash always fails but does a real Argon2 check", async () => {
  const hash = await argon2PasswordHasher.hash("a-long-test-password");
  await argon2PasswordHasher.verifyWithoutHash("warm-up");
  const time = async (check: () => Promise<boolean>) => {
    const started = performance.now();
    assert.equal(await check(), false);
    return performance.now() - started;
  };
  const wrongPassword = await time(() => argon2PasswordHasher.verify(hash, "wrong-password"));
  const noHash = await time(() => argon2PasswordHasher.verifyWithoutHash("wrong-password"));
  assert.ok(noHash > wrongPassword / 4, `no-hash check took ${noHash.toFixed(1)} ms vs ${wrongPassword.toFixed(1)} ms`);
});
