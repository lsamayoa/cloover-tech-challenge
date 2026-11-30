import "server-only";
import pino from "pino";
import type { LoggerPort, LogFields } from "@/domain/shared/ports";

const base = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "password",
      "passwordHash",
      "sessionToken",
      "tokenHash",
      "email",
      "address",
      "fullName",
      "contact",
      "request.body",
    ],
    censor: "[REDACTED]",
  },
});

export function serverLogger(bindings: LogFields = {}): LoggerPort {
  const logger = base.child(bindings);
  return {
    info: (event, fields) => logger.info(fields ?? {}, event),
    warn: (event, fields) => logger.warn(fields ?? {}, event),
    error: (event, fields, cause) => logger.error({ ...fields, ...(cause ? { err: cause } : {}) }, event),
  };
}
