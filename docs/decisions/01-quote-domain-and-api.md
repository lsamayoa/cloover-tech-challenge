# Define the quote domain and API contract
Status: resolved

## Question

What are the canonical meanings and boundaries of User, Quote request, persisted Quote, computed result, and Offer? Which input and response fields are snapshots, and what JSON contract makes quote creation, detail, personal listing, and admin listing consistent without leaking another user's data?

## Answer

- A **User** is the authenticated account that permanently owns a **Quote**. The client never supplies or changes the owner ID; the server derives it from the session.
- The quote form pre-fills full name and email from the User, but both are editable **Quote Contact** details. The contact name, email, and address are saved as the request's historical snapshot. They may differ from the owner, and they never grant access to the quote.
- A Quote is immutable after creation. Persist its request inputs and the calculated system price, principal, risk band, APRs, and three Offers. Reading a quote returns the saved result, not a recalculation. No edit or delete endpoint is in this challenge.
- `POST /api/quotes` accepts `fullName`, `email`, `address`, `monthlyConsumptionKwh`, `systemSizeKw`, and optional `downPayment`. It validates input, calculates and saves the Quote, and returns `201 { "quote": ... }`.
- `GET /api/quotes/:id` returns `200 { "quote": ... }` with the same full nested quote shape. The quote includes string `id`, ISO `createdAt`, `contact`, `inputs`, `result` (currency, system price, principal, risk band), and `offers` (term, APR, principal, monthly payment). Exact currency, numeric limits, and rounding belong to [Set pricing precision and validation rules](02-pricing-and-validation.md).
- `GET /api/quotes` returns `200 { "quotes": [...] }` with only the signed-in User's compact summaries: ID, date, system size, price, and band, sufficient to link to details.
- `GET /api/admin/quotes?q=...` returns `200 { "quotes": [...] }` with compact summaries plus owner name/email. The optional query filters the owning User's name or email, not Quote Contact details. Server-side admin and ownership policy belongs to [Choose auth and ownership boundaries](03-auth-and-ownership.md).
- Errors use `{ "error": { "code": "...", "message": "...", "fieldErrors": { ... } } }`; `fieldErrors` is present when useful for validation. HTTP status codes distinguish invalid input, unauthenticated access, forbidden access, and missing resources.

## Context

- Domain terms: [GreenQuote glossary](../../GLOSSARY.md).
- Source: the Cloover coding challenge brief.
