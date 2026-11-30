# Define verification and handoff evidence
Status: resolved

## Question

What is the smallest meaningful unit and integration test mix, local run path, health and structured logging behavior, API reference, Git history, and README trade-off narrative that demonstrate a complete and defendable core without spending the four-hour scope on ceremony?

## Answer

- The required automated suite has focused unit tests for quote input boundaries, risk thresholds, integer-cent pricing, amortization terms, and final-payment rounding. Integration tests exercise registration and login, revocable sessions, quote creation and saved-result reads, owner-only listing and detail access, Admin filtering, and the agreed 401, 403, 404, and 422 paths. Verify the selected desktop and mobile flows manually against the selected design in [User flows](05-user-flows.md); an automated browser suite is not a core gate.
- A fresh checkout must pass `npm ci`, environment setup, migration, idempotent Admin seeding, automated tests, `npm run check`, `npm run build`, and a health request before handoff. Use a disposable SQLite database for integration tests and migration verification; keep generated databases and credentials out of Git.
- Health checks SQLite connectivity and returns a small status response without database details. Request completion and unexpected failures, migration, seed, and meaningful application outcomes use the shared structured logging contract. Include request ID and safe route/status/duration/error-code context where relevant; exclude credentials, tokens, request bodies, and Quote Contact details. Unexpected server errors retain a server-side stack and return a safe API error.
- The core API reference is a concise endpoint table with representative request, success, validation, authentication, and authorization examples. Auto-rendered OpenAPI documentation remains optional after the required core is complete.
- The README covers exact setup and verification commands, a short demo path, observed test results, key trade-offs, and future deployment considerations. Keep feature commits coherent.

## Context

- The user accepted all five recommended verification and handoff choices on 2026-11-30.
- The existing runnable scaffold supplies migration and seed commands, a SQLite health route, and type-check, lint, and build scripts. Feature behavior and its tests remain to be implemented.
