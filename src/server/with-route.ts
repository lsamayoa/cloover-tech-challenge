import "server-only";
import { createScope } from "@/server/composition-root";
import { ApplicationError, TooManyAttemptsError } from "@/domain/shared/errors";
import { z } from "zod";
import { fieldErrorsOf, formErrorOf } from "@/domain/shared/validation";

export const REVIEW_FIELDS = "Please review the highlighted fields.";

type Scope = Awaited<ReturnType<typeof createScope>>;

/** Maps a failure the caller can fix to an ApplicationError; returns undefined for unexpected failures. */
export function expectedError(cause: unknown): ApplicationError | undefined {
  if (cause instanceof ApplicationError) return cause;
  if (cause instanceof z.ZodError) {
    const fieldErrors = fieldErrorsOf(cause);
    // An issue on the whole body (an array instead of an object) has no field to highlight, so it becomes the message.
    const message = Object.keys(fieldErrors).length === 0 ? formErrorOf(cause) ?? REVIEW_FIELDS : REVIEW_FIELDS;
    return new ApplicationError(422, "VALIDATION_ERROR", message, fieldErrors);
  }
  if (cause instanceof SyntaxError) return new ApplicationError(422, "INVALID_JSON", "Enter valid JSON.");
  return undefined;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * True when a browser sent this request from another site. Browsers set `Origin` on cross-site POSTs, and the host
 * is compared rather than the whole origin because a TLS-terminating proxy changes the scheme the app sees.
 */
function isCrossOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  try { return new URL(origin).host !== host; } catch { return true; }
}

export async function withRoute(
  request: Request,
  route: string,
  handle: (scope: Scope) => Promise<Response>,
): Promise<Response> {
  const requestId = crypto.randomUUID();
  const started = performance.now();
  let scope: Scope | undefined;

  try {
    if (!SAFE_METHODS.has(request.method) && isCrossOrigin(request)) {
      throw new ApplicationError(403, "CROSS_ORIGIN", "Requests from other sites are not accepted.");
    }
    scope = await createScope(requestId);
    const response = await handle(scope);
    scope.logger.info("request.completed", {
      method: request.method,
      route,
      status: response.status,
      durationMs: Math.round(performance.now() - started),
    });
    response.headers.set("X-Request-Id", requestId);
    return response;
  } catch (cause) {
    const logger = scope?.logger ?? (await import("@/infrastructure/logging/server-logger")).serverLogger({ requestId });
    const error = expectedError(cause);
    if (error) {
      logger.info("request.completed", {
        method: request.method,
        route,
        status: error.status,
        durationMs: Math.round(performance.now() - started),
        code: error.code,
      });
      return Response.json(
        { error: { code: error.code, message: error.message, ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}) } },
        {
          status: error.status,
          headers: {
            "X-Request-Id": requestId,
            ...(error instanceof TooManyAttemptsError ? { "Retry-After": String(error.retryAfterSeconds) } : {}),
          },
        },
      );
    }
    logger.error("request.failed", {
      method: request.method,
      route,
      status: 500,
      durationMs: Math.round(performance.now() - started),
      code: "INTERNAL_ERROR",
    }, cause instanceof Error ? cause : undefined);
    return Response.json(
      { error: { code: "INTERNAL_ERROR", message: "Something went wrong." } },
      { status: 500, headers: { "X-Request-Id": requestId } },
    );
  }
}
