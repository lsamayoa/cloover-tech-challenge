# API reference

All JSON errors use `{ "error": { "code": "...", "message": "..." } }`. Validation errors also include `fieldErrors`. Protected routes require the `gq_session` HttpOnly cookie issued by login. Currency is EUR; monetary values in requests and responses are euros with at most two decimals.

The interactive reference at `/api-docs` renders the generated OpenAPI 3.1 document from `/api/openapi`. Request and response schemas come from the shared Zod contracts. Route descriptions state cross-field and precision rules that JSON Schema cannot encode.

| Method | Path | Purpose | Success |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Check SQLite connectivity | `200 { "status": "ok" }` |
| `GET` | `/api/openapi` | Read the generated OpenAPI document | `200` OpenAPI 3.1 JSON |
| `POST` | `/api/auth/register` | Register a regular User | `201 { "user": ... }` |
| `POST` | `/api/auth/login` | Start a seven-day session | `200 { "user": ... }`, `Set-Cookie` |
| `POST` | `/api/auth/logout` | Revoke the current session (not the Keycloak session) | `200 { "ok": true }` |
| `GET` | `/api/auth/keycloak/start` | Browser only: redirect to Keycloak (`?register=1` opens registration) | `302`, sets `gq_oidc` |
| `GET` | `/api/auth/keycloak/callback` | Browser only: finish Keycloak sign-in | `302` to `/quotes/new` with `gq_session`, or `/login?error=…` |
| `GET` | `/api/auth/me` | Read the current User | `200 { "user": ... }` |
| `POST` | `/api/quotes` | Calculate and save a Quote | `201 { "quote": ... }` |
| `GET` | `/api/quotes?page=...` | Page through the signed-in User's summaries | `200 { "quotes": [...], "pagination": ... }` |
| `GET` | `/api/quotes/:id` | Read a saved Quote | `200 { "quote": ... }` |
| `GET` | `/api/admin/quotes?q=...&page=...` | Page through quotes filtered by owning User name or email | `200 { "quotes": [...], "pagination": ... }` |

Registration accepts `fullName`, `email`, and `password` (at least 12 characters). Login accepts `email` and `password`. Public registration always creates a regular User. A public User response has `id`, `fullName`, `email`, and `role`; it never includes a password hash or session token.

## Create a quote

```json
{
  "fullName": "Alex Rivera",
  "email": "alex@example.com",
  "address": "Berlin, Germany",
  "monthlyConsumptionKwh": 400,
  "systemSizeKw": 6,
  "downPayment": 1200
}
```

`downPayment` may be omitted and then means zero. `monthlyConsumptionKwh` is a whole number from 0 to 10,000; `systemSizeKw` is 0.1 to 30 with at most two decimals. Down payment must be nonnegative, have at most two decimals, and remain below system price.

The `201` response and the later detail response share this shape (IDs and dates vary). Each offer carries the brief's fields: `termYears`, `apr` (a percentage), `principalUsed`, and `monthlyPayment`. Amounts are EUR with two decimals, the same unit as the request; GreenQuote stores and calculates in integer cents and converts only at the API edge.

```json
{
  "quote": {
    "id": "quote-uuid",
    "createdAt": "2026-11-30T12:00:00.000Z",
    "contact": { "fullName": "Alex Rivera", "email": "alex@example.com", "address": "Berlin, Germany" },
    "inputs": { "monthlyConsumptionKwh": 400, "systemSizeKw": 6, "downPayment": 1200 },
    "result": { "currency": "EUR", "systemPrice": 7200, "principal": 6000, "riskBand": "A" },
    "offers": [
      { "termYears": 5, "apr": 6.9, "principalUsed": 6000, "monthlyPayment": 118.52 },
      { "termYears": 10, "apr": 6.9, "principalUsed": 6000, "monthlyPayment": 69.36 },
      { "termYears": 15, "apr": 6.9, "principalUsed": 6000, "monthlyPayment": 53.59 }
    ]
  }
}
```

List entries contain `id`, `createdAt`, `systemSizeKw`, `systemPrice`, and `riskBand`. Admin list entries add `owner` with the public User fields. Quote Contact may differ from owner and never grants access.
Both list endpoints default to page 1 and return at most 10 quotes, ordered newest first with ID as a stable tie breaker. The `pagination` object contains `page`, `pageSize`, `total`, and `totalPages` (at least 1). Pages beyond the last are empty; invalid page values return `422` with a `page` field error. Admin owner search is a case-insensitive literal substring match, and `q` can be combined with `page`.
The quote result UI derives monthly amortization rows from one of the saved `offers` at a time; there is no separate schedule endpoint or persisted row collection.

## Error examples

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Please review the highlighted fields.", "fieldErrors": { "downPayment": "Down payment must be less than the system price." } } }
```

Malformed or invalid input returns `422`. Missing or expired sessions return `401 UNAUTHENTICATED`. A non-Admin requesting Admin quotes receives `403 FORBIDDEN`. A missing quote, or another User's quote requested by a regular User, returns `404 NOT_FOUND`. Invalid login credentials return the same `401 INVALID_CREDENTIALS` response whether the email exists or not. Unexpected failures return `500 INTERNAL_ERROR` without internal details. Each API response includes `X-Request-Id` for log correlation.
