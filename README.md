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

## Docker

```sh
cp .env.example .env.local   # set a unique ADMIN_PASSWORD
docker compose --env-file .env.local --profile app up --build
```

The [Dockerfile](Dockerfile) has two targets. `migrate` is a one-off job that applies migrations and seeds the Admin; `runtime` (the default) is the standalone Next.js server, run as the non-root `node` user with a health check. Compose runs the job, then the server on `http://localhost:3000` (`APP_PORT` changes the host port), with SQLite on a named volume. In production the same split maps to a Cloud Run Job and a Cloud Run service.

For a production preview without Docker, run `npm run build` before `npm run start`. Restart any running `next start` process after another build; its older page output can reference CSS and JavaScript chunks that the new build no longer serves. Use `npm run dev` while editing.

## Keycloak sign-in

Keycloak is the primary sign-in when configured; email/password stays available beside it and is the only option when the `KEYCLOAK_*` variables are unset. The app runs without Docker by default.

```sh
docker compose up -d keycloak
# Uncomment the three KEYCLOAK_* lines in .env.local, then restart npm run dev.
```

Compose starts Keycloak 26 in development mode on `http://localhost:8080` and imports [keycloak/greenquote-realm.json](keycloak/greenquote-realm.json): the `greenquote-web` confidential client, the `greenquote-admin` realm role, and two dev-only accounts, `kim@example.com` / `kim-dev-only-password` (regular) and `kc-admin@example.com` / `kai-dev-only-password` (Admin). The Keycloak console is at `http://localhost:8080/admin` as `admin` / `admin-dev-only`. These credentials and the client secret exist only for local use. The realm's redirect URIs assume the app runs on port 3000.

Manual round trip: choose **Continue with Keycloak**, sign in as the Keycloak Admin, confirm **Admin quotes** appears, then **Sign out** and choose **Continue with Keycloak** again: Keycloak should ask for the password, because sign-out also ends the Keycloak session. **Register with Keycloak** opens Keycloak's own registration form.

Keycloak's login and registration pages use the `greenquote` login theme in [keycloak/themes/greenquote](keycloak/themes/greenquote/login), so they share the app's header bar, panel, fields, and buttons. It extends Keycloak's built-in `keycloak.v2` theme with one stylesheet and overrides no templates, so Keycloak upgrades keep working. `start-dev` disables theme caching: CSS edits show on reload. The realm selects the theme at import, which only happens when the container is created, so an existing container needs `docker compose up -d --force-recreate keycloak` to pick up realm changes.

The server runs the OIDC Authorization Code flow with PKCE and then issues the same seven-day `gq_session` as password login, so Keycloak tokens never reach the browser and every route keeps one authorization path. Users are linked by Keycloak subject. The first Keycloak sign-in creates a regular User, or links an existing User with the same email only when Keycloak reports that email as verified. Each sign-in refreshes the User's name, email (unless another User has it), and role from the `greenquote-admin` realm role. The [decision record](docs/decisions/11-keycloak-sign-in.md) records the full reasoning.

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
npx playwright install chromium   # once
npm run test:e2e                  # CI=1 runs it against a production build
curl -i http://localhost:3000/api/health
curl -i http://localhost:3000/api/openapi
```

[CI](.github/workflows/ci.yml) runs on every pull request: typecheck, lint, and `npm test`; then Playwright against a production build, and a Docker build that migrates, seeds, starts the image, and checks `/api/health`.

`npm test` runs the unit and integration tests with Node's test runner: unit tests live in `tests/unit/`, and database-backed tests live in `tests/integration/`, each on its own disposable SQLite file. `npm run test:e2e` runs the Playwright suite in `tests/e2e/` against `next dev` on port 3100, using a fresh database in `data/e2e` with a seeded test Admin and Keycloak switched off; it covers registration, sign-in and sign-out, the live preview, quote submission and schedules, history paging, foreign-quote 404s, the Admin 403 and owner search, the API reference, and a phone-sized project for the stacked form, card lists, and yearly schedule timeline. A failed run keeps a trace and screenshot under `test-results/`. `npm run build` checks that the standalone production bundle contains no test files; the Docker migration image copies only its runtime sources.

Unit tests cover the `AuthService` and `QuoteService` use cases through in-memory repositories (session hashing and seven-day expiry, generic login failures, idempotent Admin seeding, Keycloak subject conflicts and sign-up races, Admin-only listing and owner-search normalization), auth and quote input parsing, pagination, cookie and DTO helpers, the OIDC transaction cookie, error mapping, formatting, and Argon2id hashing. Additional integration tests exercise the MikroORM repositories directly (unique emails, lazy credentials, inclusive expiry sweeps, newest-first paging with an id tie-breaker, literal owner search, cascading deletes), API edge cases (malformed JSON, Secure cookies over HTTPS, expired sessions, Admin access to any quote, a safe 500 envelope), and the Keycloak adapter against a local OIDC discovery stub (PKCE URL, `prompt=create`, end-session URL, retried discovery).

The suite includes a migration test that seeds rows on the first migration, applies and rolls back the next, and asserts no rows are lost and the schema matches the entity metadata; four domain tests for price, risk, validation, and cent-balanced amortization; a database-backed integration test covering account sessions, quote persistence, ownership, personal and Admin pagination, Admin filtering, concurrent duplicate registration, and logout; a Keycloak integration test that drives the start and callback routes through a stub identity provider (cancellation, missing transaction, first sign-in, role and profile sync, verified-email linking, unverified-email refusal, email conflicts, and logout returning the ID token); and an OpenAPI contract test checking route coverage and schema references. The migration test also checks that a Keycloak-only User needs no password and that rollback refuses to drop one. The Keycloak round trip (sign in as the realm Admin, sign out through Keycloak, get asked for the password again) was checked against a real Keycloak 26.4 container. The integration test also parses representative API responses with the Zod response schemas used by OpenAPI. Migration, repeat Admin seed, and a health request passed during the core handoff. The desktop and mobile account, quote result, history, and schedule screens were inspected against the selected prototypes.

## Project map

- [Agent guide](AGENTS.md) points coding agents to the relevant decisions and checks.
- [Architecture boundaries](docs/ARCHITECTURE.md) explain domain, infrastructure, and request composition.
- [Design decisions](docs/decisions/) record the accepted behavior, architecture, flow, and verification decisions.
- [Selected user flows](docs/decisions/user-flows.png) show the chosen desktop and mobile screens.
- [API reference](docs/API.md) lists endpoints and response examples.
- [Interactive API docs](http://localhost:3000/api-docs) render the generated [OpenAPI document](http://localhost:3000/api/openapi) when the local app is running.

## Security notes

- Login answers in the same time for unknown and known emails: a missing password hash still costs one Argon2 check.
- Ten failed password logins for one email within fifteen minutes return `429` with `Retry-After` until the window ends. The counter lives in process memory, which fits the single-process SQLite setup; several instances would share it in Redis or add an edge limiter such as Cloud Armor. Counting per email lets someone delay one account's password login for fifteen minutes; Keycloak sign-in is unaffected.
- JSON endpoints require `Content-Type: application/json` (`415` otherwise), and mutating API requests whose `Origin` names another host get `403`, so a cross-site form cannot create quotes or sign anyone out. Server Actions have Next.js's own origin check.
- Session cookies are `Secure` whenever the request reached the proxy over HTTPS (`X-Forwarded-Proto`), for both the API and the forms.
- Every response carries a Content Security Policy limited to `frame-ancestors`, `base-uri`, `object-src`, and `form-action`, plus `X-Frame-Options`, `nosniff`, a referrer policy, and HSTS. A nonce-based script policy is the next step.

## API units

Requests and responses use EUR with at most two decimals, and each offer carries the brief's fields: `termYears`, `apr` (a percentage such as `6.9`), `principalUsed`, and `monthlyPayment`. Storage and pricing use integer cents and APR basis points; the conversion happens only in the API's DTOs, so no calculation runs on floating-point euros.

## Trade-offs and future deployment

Quote results are immutable snapshots: reads never recalculate a past offer after pricing rules change. Offers live as typed JSON on Quote, while fields needed for lists and ownership remain columns. Quote lists use database limit, offset, and total count; Admin search is one joined query with a literal substring predicate on the owning User. `instr(lower(...))` cannot use an index, so a large account base would move to a full-text index or a dedicated search store. Offset pages can shift as new quotes are added between requests. SQLite and one process keep the local setup short; a multi-instance deployment would move to a shared database and use managed secrets, HTTPS, centralized JSON log collection, and migration execution during release. The required email/password baseline stays independent of Keycloak.
The form preview is provisional and uses the same Zod numeric schema and stateless Quote domain service as submission; the server remains authoritative. The ORM connection, base logger, hasher, clock, and Quote domain service are shared per process, while EntityManagers, repositories, and the `AuthService` and `QuoteService` use cases are request scoped. Auth input schemas and Keycloak claim parsing are pure functions called by `AuthService`.

The web app submits forms through Server Actions and server-rendered pages call the same use cases directly. This lets forms work before JavaScript loads and avoids an internal HTTP round trip. The JSON API remains available for external consumers; its routes apply the same auth, ownership, and quote rules through those use cases. Maintaining both transports adds parsing and response mapping work. The brief says the **Get pre-qualification** action "calls your API"; this implementation sends that form to a Server Action instead of `POST /api/quotes`, so it does not meet that wording literally even though the endpoint exists and performs the same operation.

Amortization rows are derived from each saved Offer when viewed, with cent-rounded monthly interest and an adjusted final payment that clears the balance. Rows are not persisted, so the schedule logic should be versioned alongside pricing rules if historical reproduction must survive future calculation changes.
Keycloak only decides who a User is at sign-in. GreenQuote sessions do not refresh against Keycloak, so removing the `greenquote-admin` role or disabling a Keycloak account takes effect at the User's next Keycloak sign-in or when their seven-day session ends; a deployment needing faster revocation would shorten sessions or add back-channel logout. The Keycloak role is authoritative for linked Users, so linking the seeded Admin's email to a Keycloak account without the role demotes it. `POST /api/auth/logout` ends only the GreenQuote session; the app's **Sign out** button also redirects through Keycloak's logout. The OIDC transaction cookie is HttpOnly and path-scoped but unsigned; state, nonce, and PKCE checks reject a mismatched callback.

## What I'd do next

1. Move to Cloud SQL Postgres and deploy the `runtime` image to Cloud Run, with migrations as a Cloud Run Job, secrets in Secret Manager, and the login limiter in Memorystore.
2. Split `/api/health` (process alive) from a readiness check that queries the database.
3. Add a nonce-based script Content Security Policy, an axe accessibility scan in Playwright, and a coverage threshold in CI.
4. Sweep expired sessions on a schedule rather than only when their User signs in again.
5. PDF export of a quote with its schedule.
