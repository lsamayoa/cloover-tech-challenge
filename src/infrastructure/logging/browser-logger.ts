import pino from "pino";
import type { LoggerPort } from "@/domain/shared/ports";

const base = pino({ browser: { asObject: true }, level: "info" });

export const browserLogger: LoggerPort = {
  info: (event, fields) => base.info(fields ?? {}, event),
  warn: (event, fields) => base.warn(fields ?? {}, event),
  error: (event, fields) => base.error(fields ?? {}, event),
};
