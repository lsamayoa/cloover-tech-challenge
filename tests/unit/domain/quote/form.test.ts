import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { quoteRequestFromForm } from "@/domain/quote/form";
import { quoteRequestFieldErrors } from "@/domain/quote/validation";

const filled = { fullName: "Alex", email: "alex@example.com", address: "Berlin", monthlyConsumptionKwh: "400", systemSizeKw: "6.5", downPayment: "1200.50" };

describe("quoteRequestFromForm", () => {
  test("turns numeric text into numbers and keeps text fields as typed", () => {
    assert.deepEqual(quoteRequestFromForm(filled), {
      fullName: "Alex", email: "alex@example.com", address: "Berlin", monthlyConsumptionKwh: 400, systemSizeKw: 6.5, downPayment: 1200.5,
    });
  });

  test("an empty down payment is zero, so the field is optional", () => {
    assert.equal(quoteRequestFromForm({ ...filled, downPayment: "" }).downPayment, 0);
    assert.equal(quoteRequestFromForm({ ...filled, downPayment: "   " }).downPayment, 0);
    assert.deepEqual(quoteRequestFieldErrors(quoteRequestFromForm({ ...filled, downPayment: "" })), {});
  });

  test("empty consumption and system size are missing, and the schema asks for them", () => {
    const body = quoteRequestFromForm({ ...filled, monthlyConsumptionKwh: "", systemSizeKw: " " });
    assert.equal(body.monthlyConsumptionKwh, null);
    assert.equal(body.systemSizeKw, null);
    assert.deepEqual(quoteRequestFieldErrors(body), {
      monthlyConsumptionKwh: "Enter your monthly consumption in kWh.",
      systemSizeKw: "Enter the system size in kW.",
    });
  });

  test("text that is not a number fails validation instead of becoming zero", () => {
    const body = quoteRequestFromForm({ ...filled, systemSizeKw: "six", downPayment: "lots" });
    assert.ok(Number.isNaN(body.systemSizeKw));
    assert.deepEqual(Object.keys(quoteRequestFieldErrors(body)).sort(), ["downPayment", "systemSizeKw"]);
  });

  test("missing or non-text entries, such as an uploaded file, read as empty", () => {
    const formData = new FormData();
    formData.set("fullName", "Alex");
    formData.set("address", new Blob(["Berlin"]));
    const body = quoteRequestFromForm(Object.fromEntries(formData));
    assert.equal(body.fullName, "Alex");
    assert.equal(body.address, "");
    assert.equal(body.email, "");
    assert.equal(body.downPayment, 0);
  });
});
