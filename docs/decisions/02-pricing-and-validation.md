Title: Set pricing precision and validation rules

## Question

Which currency, numeric representation, rounding points, input limits, and error responses should apply to system price, down payment, principal, risk band, APR, and the three amortized offers? How should boundary values and invalid combinations behave so both implementation and tests are unambiguous?

## Answer

- Use EUR throughout. Represent and persist all monetary amounts as integer cents; convert to two-decimal EUR amounts for display. Accept `downPayment` with at most two decimal places and convert it to cents before calculation. An omitted down payment means zero.
- Accept `monthlyConsumptionKwh` as a finite whole number from 0 through 10,000 inclusive. Accept `systemSizeKw` as a finite number from 0.1 through 30 inclusive, with at most two decimal places. Reject negative values, values beyond the bounds, nonnumeric values, and excess precision.
- Compute `systemPriceCents = systemSizeKw * 120000` and `principalCents = systemPriceCents - downPaymentCents`. Require `0 <= downPaymentCents < systemPriceCents`, so every saved quote has positive principal. The multiplication is exact at the accepted system-size precision; validate the input before calculating.
- Apply the brief's risk rules in order: A when consumption is at least 400 and system size at most 6; otherwise B when consumption is at least 250; otherwise C. The thresholds are inclusive. Keep base APR fixed by band at 690, 890, and 1190 basis points respectively; offer terms are 5, 10, and 15 years.
- For each offer, use monthly rate `r = (aprBasisPoints / 10000) / 12` and installment count `n = termYears * 12`. Calculate `monthlyPayment = principal * r / (1 - (1 + r)^(-n))`, using the unrounded rate and principal. Round only the final nonnegative payment to the nearest cent (half up); persist or return integer `monthlyPaymentCents`. Do not compound rounding across offers.
- Return HTTP 422 for malformed or semantically invalid quote input, with the agreed `{ "error": { "code": "...", "message": "...", "fieldErrors": { ... } } }` envelope. Identify invalid fields, including `downPayment` when it equals or exceeds system price. The API's other authentication, authorization, and missing-resource statuses remain distinct.
- Boundary cases to verify: consumption 0, 250, and 400; size 0.1, 6, and 30; omitted and zero down payment; down payment one cent below price; and invalid full-price down payment. All three offers use the same saved principal and the band APR.

## Context

- Human decisions in this ticket: accepted EUR, integer cents and final-payment rounding, accepted the proposed numeric limits, and chose HTTP 422 for validation failures.
- Source pricing rules: the Cloover coding challenge brief.
