import "server-only";
import { z } from "zod";
import { ApplicationError } from "@/domain/shared/errors";
import { fieldErrorsOf, formErrorOf } from "@/domain/shared/validation";

const REVIEW_FIELDS = "Please review the highlighted fields.";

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
