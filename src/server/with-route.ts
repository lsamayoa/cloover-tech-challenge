import "server-only";
import { createScope } from "@/server/composition-root";
import { ApplicationError } from "@/domain/shared/errors";
import { z } from "zod";

type Scope = Awaited<ReturnType<typeof createScope>>;

/** Maps a failure the caller can fix to an ApplicationError; returns undefined for unexpected failures. */
export function expectedError(cause: unknown): ApplicationError | undefined {
  if (cause instanceof ApplicationError) return cause;
  if (cause instanceof z.ZodError) {
    const fieldErrors = Object.entries(z.flattenError(cause).fieldErrors)
      .flatMap(([field, messages]) => Array.isArray(messages) && typeof messages[0] === "string" ? [[field, messages[0]]] : []);
    return new ApplicationError(422, "VALIDATION_ERROR", "Please review the highlighted fields.", Object.fromEntries(fieldErrors));
  }
  if (cause instanceof SyntaxError) return new ApplicationError(422, "INVALID_JSON", "Enter valid JSON.");
  return undefined;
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
        { status: error.status, headers: { "X-Request-Id": requestId } },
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
