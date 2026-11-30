import assert from "node:assert/strict";
import test from "node:test";
import { QUOTES_PAGE_SIZE, pageMetadata, pageNumberSchema, quotePageQuerySchema } from "@/domain/shared/pagination";

test("page numbers are positive whole numbers written without padding", () => {
  assert.equal(pageNumberSchema.parse("1"), 1);
  assert.equal(pageNumberSchema.parse("25"), 25);
  assert.equal(pageNumberSchema.parse("1000000"), 1_000_000);
  for (const value of ["0", "01", "-1", "1.5", "1e3", " 2", "abc", "", "1000001"]) {
    assert.equal(pageNumberSchema.safeParse(value).success, false, `accepted ${JSON.stringify(value)}`);
  }
  assert.equal(pageNumberSchema.safeParse(2).success, false, "query values arrive as strings");
  assert.deepEqual(quotePageQuerySchema.parse({ page: "3" }), { page: 3 });
});

test("page metadata reports at least one page and rounds partial pages up", () => {
  assert.equal(QUOTES_PAGE_SIZE, 10);
  assert.deepEqual(pageMetadata(1, 0), { page: 1, pageSize: 10, total: 0, totalPages: 1 });
  assert.deepEqual(pageMetadata(1, 10), { page: 1, pageSize: 10, total: 10, totalPages: 1 });
  assert.deepEqual(pageMetadata(2, 11), { page: 2, pageSize: 10, total: 11, totalPages: 2 });
  assert.deepEqual(pageMetadata(9, 21), { page: 9, pageSize: 10, total: 21, totalPages: 3 }, "a page past the end keeps its number");
});
