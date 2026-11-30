export class ApplicationError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

/** Too many failed attempts for one key; `retryAfterSeconds` becomes the HTTP `Retry-After` header. */
export class TooManyAttemptsError extends ApplicationError {
  constructor(readonly retryAfterSeconds: number) {
    super(429, "TOO_MANY_ATTEMPTS", "Too many failed sign-in attempts. Wait a few minutes, then try again.");
  }
}
