import assert from "node:assert/strict";
import test from "node:test";
import { memoryAttemptLimiter } from "@/infrastructure/security/memory-attempt-limiter";

const at = (seconds: number) => new Date(Date.UTC(2026, 11, 1, 10, 0, seconds));

test("a key may try until it reaches the limit, then waits for the rest of its window", () => {
  const limiter = memoryAttemptLimiter({ maxFailures: 3, windowMs: 60_000 });
  for (const second of [0, 1, 2]) {
    assert.equal(limiter.retryAfterSeconds("login:a", at(second)), 0);
    limiter.recordFailure("login:a", at(second));
  }
  assert.equal(limiter.retryAfterSeconds("login:a", at(10)), 50, "the window started at the first failure");
  assert.equal(limiter.retryAfterSeconds("login:b", at(10)), 0, "keys are counted separately");
  assert.equal(limiter.retryAfterSeconds("login:a", at(60)), 0, "a new window starts once the old one ends");
});

test("reset clears a key's failures", () => {
  const limiter = memoryAttemptLimiter({ maxFailures: 1, windowMs: 60_000 });
  limiter.recordFailure("login:a", at(0));
  assert.ok(limiter.retryAfterSeconds("login:a", at(1)) > 0);
  limiter.reset("login:a");
  assert.equal(limiter.retryAfterSeconds("login:a", at(1)), 0);
});
