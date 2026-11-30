import "server-only";
import type { AttemptLimiterPort } from "@/domain/shared/ports";

type Window = { failures: number; startedAt: number };

/**
 * A fixed-window failure counter held in this process's memory. It suits the single-process SQLite deployment;
 * several instances would share the counts in Redis or rely on an edge limiter such as Cloud Armor.
 */
export function memoryAttemptLimiter({ maxFailures, windowMs }: { maxFailures: number; windowMs: number }): AttemptLimiterPort {
  const windows = new Map<string, Window>();
  const live = (key: string, now: number) => {
    const window = windows.get(key);
    if (window && now - window.startedAt >= windowMs) windows.delete(key);
    return windows.get(key);
  };
  return {
    retryAfterSeconds(key, now) {
      const window = live(key, now.getTime());
      return window && window.failures >= maxFailures ? Math.ceil((window.startedAt + windowMs - now.getTime()) / 1000) : 0;
    },
    recordFailure(key, now) {
      const at = now.getTime();
      const window = live(key, at);
      if (window) window.failures++;
      else windows.set(key, { failures: 1, startedAt: at });
      // Keep memory bounded when many different emails are tried.
      if (windows.size > 10_000) for (const name of windows.keys()) live(name, at);
    },
    reset(key) {
      windows.delete(key);
    },
  };
}
