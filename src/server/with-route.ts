import { createScope } from "@/server/composition-root";

type Scope = Awaited<ReturnType<typeof createScope>>;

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
