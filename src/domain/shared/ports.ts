export type LogFields = {
  requestId?: string;
  method?: string;
  route?: string;
  status?: number;
  durationMs?: number;
  code?: string;
  userId?: string;
  quoteId?: string;
};

export interface LoggerPort {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields, cause?: Error): void;
}

export interface ClockPort {
  now(): Date;
}

export interface PasswordHasherPort {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
  /** Does the work of `verify` when there is no stored hash, so an unknown email answers as slowly as a wrong password. */
  verifyWithoutHash(password: string): Promise<false>;
}

/** Counts failed attempts per key (for example one account's email) and says when a key must wait. */
export interface AttemptLimiterPort {
  /** Seconds until `key` may try again; 0 when it may try now. */
  retryAfterSeconds(key: string, now: Date): number;
  recordFailure(key: string, now: Date): void;
  reset(key: string): void;
}
