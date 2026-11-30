import "server-only";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { createScope, type Scope } from "./composition-root";
import { expectedError } from "./error-mapping";

/** What a form shows after a failed submission. `values` refills fields, since React resets a form after its action. */
export type FormState = {
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

/**
 * Server Action counterpart of `withRoute`: resolves a request scope, logs the outcome with the same contract,
 * and turns expected failures into form state. On success the handler returns the path to redirect to.
 */
export async function withAction(
  action: string,
  formData: FormData,
  handle: (scope: Scope) => Promise<string>,
): Promise<FormState> {
  const requestId = randomUUID();
  const started = performance.now();
  const values = Object.fromEntries(
    [...formData.entries()].flatMap(([name, value]) => typeof value === "string" && !name.startsWith("$ACTION") && name !== "password" ? [[name, value]] : []),
  );
  let scope: Scope | undefined;
  let destination: string;
  try {
    scope = await createScope(requestId);
    destination = await handle(scope);
  } catch (cause) {
    const logger = scope?.logger ?? (await import("@/infrastructure/logging/server-logger")).serverLogger({ requestId });
    const error = expectedError(cause);
    const durationMs = Math.round(performance.now() - started);
    if (!error) {
      logger.error("action.failed", { method: "ACTION", route: action, status: 500, durationMs, code: "INTERNAL_ERROR" }, cause instanceof Error ? cause : undefined);
      return { message: "Something went wrong. Please try again.", values };
    }
    logger.info("action.completed", { method: "ACTION", route: action, status: error.status, durationMs, code: error.code });
    return { message: error.message, fieldErrors: error.fieldErrors, values };
  }
  scope.logger.info("action.completed", { method: "ACTION", route: action, status: 303, durationMs: Math.round(performance.now() - started) });
  redirect(destination);
}
