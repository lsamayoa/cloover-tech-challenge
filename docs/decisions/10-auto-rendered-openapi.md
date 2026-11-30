# Decide whether to add auto-rendered OpenAPI documentation
Status: resolved

## Question

After the verified core and amortization schedule, should this submission include optional auto-rendered OpenAPI documentation? If so, what should generate the schema, how should it be served, and how should it be kept aligned with the actual Zod-validated API contract?

## Context

- The challenge lists auto-rendered OpenAPI documentation as optional work after the core. The project already has a concise hand-written `docs/API.md` reference.
- The required automated checks and production build pass; quote creation, authentication, ownership, Admin search, and pagination have integration coverage.
- Domain input validation uses Zod, while route handlers map responses and errors directly. There is no OpenAPI generator or viewer dependency yet.
- The map places Keycloak after this decision so optional work stays sequenced.

## Comments

- 2026-11-30 — The user accepted including optional auto-rendered OpenAPI documentation. Generation, serving, and contract alignment remain to decide.
- 2026-11-30 — The user accepted all recommended generation, delivery, and coverage choices.

## Answer

- Include the optional auto-rendered OpenAPI documentation after the verified core and amortization work.
- Generate an OpenAPI 3.1 document from shared Zod request, query, and response schemas. Declare operation paths, methods, statuses, and the `gq_session` cookie security scheme centrally. Document cross-field refinements in prose where Zod cannot express them in JSON Schema.
- Serve the generated JSON specification and a locally bundled interactive reference page, both readable without sign-in for this local submission. Do not put credentials or example secrets in the specification.
- Cover every current API endpoint, including authentication and validation error responses. Add a contract test that checks coverage and representative responses against the shared schemas.
