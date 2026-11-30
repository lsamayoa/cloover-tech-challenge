# Design decisions

Each record states the question, the chosen answer, and the context behind it. They were settled before the matching code was written; the README's trade-offs section covers what changed while building.

1. [Quote domain and API contract](01-quote-domain-and-api.md): account ownership is separate from editable quote contact details; saved calculations are immutable, and quote endpoints use consistent full-detail and summary envelopes.
2. [Pricing precision and validation](02-pricing-and-validation.md): EUR amounts use integer cents, bounded inputs, fixed APR basis points, final-payment rounding, and HTTP 422 validation errors.
3. [Auth and ownership](03-auth-and-ownership.md): self-registration and revocable cookie sessions support server-enforced ownership, with an environment-seeded Admin.
4. [Application and persistence boundaries](04-application-architecture.md): MikroORM and SQLite behind domain services wired in one composition root, thin entry points, and one structured logging contract.
5. [User flows](05-user-flows.md): a stacked mobile layout; on desktop, a split form-and-estimate layout for account and quote pages and compact tables for quote lists.
6. [Verification and handoff](06-verification-and-handoff.md): pricing unit tests, auth and quote integration tests, safe health and logs, an API reference, and a focused README.
7. [Amortization schedule](07-amortization-schedule.md): each saved Offer shows a derived monthly schedule below the result, as a table on desktop and a yearly timeline on mobile.
8. [Shared domain services and validation](08-shared-domain-services-and-validation.md): `QuoteRules` serves preview and submission, `QuoteUseCases` coordinates persistence and ownership, and `AuthService` calls pure account validation.
9. [Quote list pagination](09-quote-list-pagination.md): ten-quote pages with totals, Admin owner search kept across pages.
10. [OpenAPI documentation](10-auto-rendered-openapi.md): OpenAPI 3.1 generated from the shared Zod contracts, served as JSON and an interactive reference.
11. [Keycloak sign-in](11-keycloak-sign-in.md): a server-side OIDC code flow that ends in the app's own session, linked by Keycloak subject with role sync at sign-in; email/password stays available.

Out of scope: production deployment, PDF export, and identity providers other than Keycloak.
