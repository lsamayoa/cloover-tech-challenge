import assert from "node:assert/strict";
import test from "node:test";
import { date, euro } from "@/ui/format";

test("euro formats integer cents as euros with two decimals", () => {
  assert.equal(euro(0), "€0.00");
  assert.equal(euro(1), "€0.01");
  assert.equal(euro(11852), "€118.52");
  assert.equal(euro(3_600_000), "€36,000.00");
});

test("date shows a medium British date", () => {
  assert.equal(date(new Date("2026-11-30T12:00:00.000Z")), "30 Nov 2026");
});
