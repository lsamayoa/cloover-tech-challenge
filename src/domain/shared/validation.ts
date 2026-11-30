import { z } from "zod";

export type FieldErrors = Record<string, string>;

/** The first message for each invalid field, as both the API and the browser forms show them. */
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  return Object.fromEntries(
    Object.entries(z.flattenError(error).fieldErrors)
      .flatMap(([field, messages]) => Array.isArray(messages) && typeof messages[0] === "string" ? [[field, messages[0]]] : []),
  );
}

/** A message for an issue on the whole value rather than one field, such as a body that is not an object. */
export function formErrorOf(error: z.ZodError): string | undefined {
  return z.flattenError(error).formErrors[0];
}
