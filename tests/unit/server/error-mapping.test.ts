import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { ApplicationError } from "@/domain/shared/errors";
import { expectedError } from "@/server/error-mapping";
import { quoteRequestSchema } from "@/domain/quote/validation";

test("ApplicationErrors pass through unchanged", () => {
  const error = new ApplicationError(403, "FORBIDDEN", "Admin access required.");
  assert.equal(expectedError(error), error);
});

test("Zod errors become a 422 with the first message for each field", () => {
  const schema = z.object({
    email: z.email("Enter an email.").min(100, "Too short."),
    password: z.string().min(12, "Use at least 12 characters."),
    nested: z.object({ value: z.number() }),
  });
  const result = schema.safeParse({ email: "x", password: "short", nested: { value: "x" } });
  assert.equal(result.success, false);
  const mapped = expectedError(result.error);
  assert.ok(mapped);
  assert.equal(mapped.status, 422);
  assert.equal(mapped.code, "VALIDATION_ERROR");
  assert.equal(mapped.message, "Please review the highlighted fields.");
  assert.equal(mapped.fieldErrors?.email, "Enter an email.");
  assert.equal(mapped.fieldErrors?.password, "Use at least 12 characters.");
  assert.ok(mapped.fieldErrors?.nested, "a nested failure is reported on its top-level field");
});

test("a refinement on the whole object surfaces on its path", () => {
  const schema = z.object({ a: z.number(), b: z.number() }).refine(value => value.a < value.b, { path: ["b"], message: "b must exceed a." });
  assert.deepEqual(expectedError(schema.safeParse({ a: 2, b: 1 }).error)?.fieldErrors, { b: "b must exceed a." });
});

test("malformed JSON is a 422 and anything else is unexpected", () => {
  let syntax: unknown;
  try { JSON.parse("{"); } catch (error) { syntax = error; }
  assert.deepEqual({ ...expectedError(syntax) }, { status: 422, code: "INVALID_JSON", fieldErrors: undefined });
  assert.equal(expectedError(syntax)?.message, "Enter valid JSON.");
  assert.equal(expectedError(new Error("database is locked")), undefined);
  assert.equal(expectedError(new TypeError("x is undefined")), undefined);
  assert.equal(expectedError("string failure"), undefined);
  assert.equal(expectedError(undefined), undefined);
});

test("a body that is not an object explains itself instead of highlighting no field", () => {
  const result = quoteRequestSchema.safeParse([]);
  assert.ok(!result.success);
  const mapped = expectedError(result.error);
  assert.equal(mapped?.status, 422);
  assert.equal(mapped?.message, "Send the quote as a JSON object.");
  assert.deepEqual(mapped?.fieldErrors, {});
});
