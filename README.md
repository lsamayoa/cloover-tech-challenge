# GreenQuote

Residential solar financing pre-qualification challenge built with Next.js, TypeScript, MikroORM, and SQLite. Users can register, sign in, create and revisit saved quotes; an environment-seeded Admin can filter quotes by owning User.

## Local setup

Requires Node.js 22.17 or newer and npm.

```sh
npm ci
cp .env.example .env.local
# Set a unique ADMIN_PASSWORD in .env.local before seeding.
npm run db:migrate
npm run db:seed-admin
npm run dev
```

Open `http://localhost:3000`; `GET /api/health` checks the database connection. `npm run check` runs TypeScript and ESLint; `npm run build` checks the production bundle. The SQLite database lives at `data/greenquote.sqlite` by default and is ignored by Git.

The interactive API reference is at `/api-docs`; its generated OpenAPI 3.1 JSON is at `/api/openapi`. Both are available locally without signing in. The reference describes the `gq_session` cookie but contains no credentials.

For a production preview, run `npm run build` before `npm run start`. Restart any running `next start` process after another build; its older page output can reference CSS and JavaScript chunks that the new build no longer serves. Use `npm run dev` while editing.

## Demo path

1. Register a regular User, then sign in.
2. Create a quote with contact details, monthly consumption, system size, and an optional down payment. The New quote preview updates system price and amount to finance as numeric inputs change. The saved result preserves the submitted inputs and shows three financing offers. Open any offer's monthly amortization schedule below the result.
3. Open **My quotes**, move through ten quotes at a time, revisit a result, and sign out. A regular User cannot read another User's quote or access Admin quotes.
4. Sign in as the seeded Admin to page through all quotes and filter by the owning User's name or email. The filter persists across pages and does not use Quote Contact details.

Desktop account and quote screens use the Split estimate layout; desktop lists use Compact review. At 700 px and below, the form and live preview stack into one column. The top navigation exposes Admin quotes only to Admin accounts.
The schedule uses a statement table on desktop and a yearly timeline of monthly payments on mobile.

## Verification

```sh
npm test
npm run check
npm run build
curl -i http://localhost:3000/api/health
curl -i http://localhost:3000/api/openapi
```

The suite includes a migration test that seeds rows on the first migration, applies and rolls back the next, and asserts no rows are lost and the schema matches the entity metadata; four domain tests for price, risk, validation, and cent-balanced amortization; a database-backed integration test covering account sessions, quote persistence, ownership, personal and Admin pagination, Admin filtering, concurrent duplicate registration, and logout; and an OpenAPI contract test checking route coverage and schema references. The integration test also parses representative API responses with the Zod response schemas used by OpenAPI. Migration, repeat Admin seed, and a health request passed during the core handoff. The desktop and mobile account, quote result, history, and schedule screens were inspected against the selected prototypes.

## Project map

- [Agent guide](AGENTS.md) points coding agents to the relevant decisions and checks.
- [Architecture boundaries](docs/ARCHITECTURE.md) explain domain, infrastructure, and request composition.
- [Design decisions](docs/decisions/) record the accepted behavior, architecture, flow, and verification decisions.
- [Selected user flows](docs/decisions/user-flows.png) show the chosen desktop and mobile screens.
- [API reference](docs/API.md) lists endpoints and response examples.
- [Interactive API docs](http://localhost:3000/api-docs) render the generated [OpenAPI document](http://localhost:3000/api/openapi) when the local app is running.

## Trade-offs and future deployment

Quote results are immutable snapshots: reads never recalculate a past offer after pricing rules change. Offers live as typed JSON on Quote, while fields needed for lists and ownership remain columns. Quote lists use database limit, offset, and total count; Admin search is one joined query with a literal substring predicate on the owning User. `instr(lower(...))` cannot use an index, so a large account base would move to a full-text index or a dedicated search store. Offset pages can shift as new quotes are added between requests. SQLite and one process keep the local setup short; a multi-instance deployment would move to a shared database and use managed secrets, HTTPS, centralized JSON log collection, and migration execution during release. The required email/password baseline remains independent of any later Keycloak integration.
The form preview is provisional and uses the same Zod numeric schema and stateless Quote domain service as submission; the server remains authoritative. The ORM connection, base logger, hasher, clock, and domain services are shared per process, while EntityManagers, repositories, and the `AuthService` and `QuoteService` use cases are request scoped.
Amortization rows are derived from each saved Offer when viewed, with cent-rounded monthly interest and an adjusted final payment that clears the balance. Rows are not persisted, so the schedule logic should be versioned alongside pricing rules if historical reproduction must survive future calculation changes.
