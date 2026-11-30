# Decide whether and how to show an amortization schedule
Status: resolved

## Question

With the required core implemented and verified, should the optional quote result include an amortization schedule? If so, which saved offer should the schedule describe, what rows and totals should it show, and should it be a calculated view of the immutable saved offer or another persisted snapshot?

## Context

- The challenge lists an amortization schedule as optional work. The core result already saves 5, 10, and 15 year offers with monthly payment in integer cents.
- The selected Split estimate result gives the left column to submitted inputs and the right column to offered terms. The mobile result stacks those sections.
- The core verification and handoff gate is complete; optional work must preserve the required flow and clear Git history.

## Answer

- Include an optional amortization schedule after the verified core. Each saved Offer opens its own schedule, with every month's payment, principal, interest, and remaining balance plus totals. Adjust the final payment to clear the balance exactly.
- Derive the schedule from the immutable saved Offer when viewed; do not persist monthly rows. Place the schedule below the quote result so the selected Split estimate columns retain their widths.
- Use a statement table on desktop and a yearly timeline on mobile, chosen over a term sidebar after comparing three layouts in a throwaway prototype.

