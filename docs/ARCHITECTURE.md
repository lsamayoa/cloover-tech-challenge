# Architecture boundaries

GreenQuote uses Next.js App Router for transport and presentation, per-domain folders that hold validation and pricing rules, use-case services, and MikroORM adapters for SQLite, with a `shared` domain folder for ports, errors, and pagination. Dependencies point inward:

```text
app routes / server-rendered pages / client components
                     ↓
   domain use cases (AuthService, QuoteUseCases) → runtime ports
                     ↓                                  ↑
 domain model + repository interfaces          infrastructure adapters
                     ↑                                  ↓
   domain entities + repositories                Pino / Argon2id
```

## Code placement

| Concern | Location | Boundary |
| --- | --- | --- |
| Quote and account models, input schemas, pricing, amortization, and repository interfaces | `src/domain/quote/`, `src/domain/auth/` | Zod validation and pure rules; no HTTP, React, or ORM |
| Database entities and repositories | `src/domain/<domain>/entities.ts` and `repositories.ts` | Map records to that domain's values; no business rules; the only domain code that may import MikroORM |
| Register, login, and session use cases (`AuthService`) | `src/domain/auth/auth-service.ts` | Constructor-injected ports; coordinates auth rules and persistence |
| Quote create, read, and list use cases (`QuoteUseCases`) | `src/domain/quote/quote-use-cases.ts` | Constructor-injected ports; coordinates quote rules, ownership, and persistence |
| Shared runtime ports, application errors, and pagination | `src/domain/shared/` | No use cases; used by both domains' services |
| API handlers and pages | `src/app/` | Validate transport, resolve scope, call a use case, map outcome |
| Password hashing, the login attempt limiter, and structured logging | `src/infrastructure/` | Implement the ports in `src/domain/shared/ports.ts` |
| Keycloak sign-in port and OIDC client | `src/domain/auth/identity-provider.ts` and `keycloak-identity-provider.ts` | The port and its claims types; the adapter is the only code that may import openid-client |
| Keycloak HTTP glue | `src/server/keycloak.ts` | Start-to-callback cookie and the login page's error codes and messages |
| HTTP transport helpers | `src/server/http.ts`, `cookies.ts`, `api-dto.ts`, and `error-mapping.ts` | JSON and redirects, cookies, response DTOs, and error mapping shared by entry points |
| Object construction and request scope | `src/server/composition-root.ts` | One ORM initialization; forked EntityManager and bound logger per request |

Tests live outside application source in `tests/unit/`, `tests/integration/`, and `tests/e2e/`. `src/domain/shared/ports.ts` defines runtime ports. Each domain owns its persistence: `src/domain/auth/model.ts` defines the User and Session records and repository interfaces, and `src/domain/quote/model.ts` defines the Quote repository interface beside the Quote model. Their MikroORM entities and repositories live beside it in `entities.ts` and `repositories.ts`. An ESLint boundary rejects MikroORM, openid-client, Next.js, and React imports elsewhere in `src/domain/`, rejects imports of those adapter files (including the Keycloak adapter) from domain rules, and rejects any domain import of `src/app`, `src/server`, `src/ui`, or `src/infrastructure`. The composition root is the only place that selects concrete implementations. Scripts use the same root. Keep the Quote Contact snapshot separate from the authenticated User who owns the Quote.

Quote list use cases request bounded pages and counts through repository ports. Personal pages filter by owner ID. Admin pages run one joined query that filters on the owning User's name or email with a literal `instr` match (so `%` and `_` are plain characters) and returns each quote with its owner. `src/domain/shared/pagination.ts` owns the shared page size, Zod query schema, and response metadata; page components pass validated URL state into use cases.

`QuoteRules` combines validation, pricing, and amortization for the New quote preview, saved quote creation, and offer schedules. Its module-level instance is injected into `QuoteUseCases`; the browser bundles its own stateless instance. `src/domain/auth/validation.ts` holds account schemas and pure login and Keycloak claim parsing, which `AuthService` calls directly. Zod schemas throw `ZodError` directly, and `error-mapping.ts` maps their field errors to an `ApplicationError` with status 422 for route handlers and Server Actions. Login continues to return one generic invalid-credentials response.

`src/server/api-contract.ts` defines Zod response schemas. `src/server/openapi.ts` converts the shared request, query, and response schemas to OpenAPI 3.1 and supplies explicit route, status, and cookie-security metadata. The public `/api/openapi` route serves that module-level document; `/api-docs` renders it with the locally bundled Scalar React reference. Custom Zod refinements remain described in the operation text and covered by behavior tests. A route-coverage test catches undocumented new handlers, while integration tests parse representative real responses with the same response schemas.

## Keycloak sign-in

Keycloak is part of the auth domain. `src/domain/auth/identity-provider.ts` defines `IdentityProviderPort`, which hides the OIDC client, and `keycloak-identity-provider.ts` implements it beside the domain, the same way `repositories.ts` implements the repository interfaces. `keycloakIdentityProvider` runs discovery once per process (retried after a failure), builds the PKCE authorization URL, exchanges the code, and returns the ID token's claims; `AuthService.signInWithIdentity` turns those claims into a linked or new User and a normal session. The composition root builds the provider only when all `KEYCLOAK_*` variables are set, and `Scope.identity` is null otherwise; integration tests swap in a stub with `replaceIdentityProvider`. The start and callback route handlers only answer with 302 redirects. `src/server/keycloak.ts` owns the path-scoped `gq_oidc` cookie that carries the OIDC transaction, and the one list of login error codes that the routes send and the login page explains. Logout returns the session's stored ID token so the Sign out Server Action can redirect through Keycloak's end-session endpoint.

## Persistence

MikroORM lists every schema and migration explicitly in `mikro-orm.config.ts`; do not rely on runtime glob discovery in Next.js. The ORM connection, base Pino logger, password hasher, clock, and stateless `QuoteRules` instance are shared per process. Each request forks an EntityManager and constructs repositories, `AuthService` and `QuoteUseCases`, and a request-bound logger. Storage uses `User`, `Session`, and `Quote` records. `Session.user` and `Quote.owner` are many-to-one relations with cascading foreign keys, `role` and `riskBand` are enum properties backed by CHECK constraints, and `offers` is typed JSON, so entity metadata matches the migrated schema exactly; `tests/integration/migrations.test.ts` asserts an empty schema diff. `passwordHash` is a lazy, nullable property (Keycloak-only Users have none): only `UserRepository.findStoredByEmail` loads it, and `UserAccount`, the type every other layer sees, has no credential field. The email's unique index, not a read-then-insert check, rejects duplicate sign-ups; the repository maps that violation to `EmailAlreadyRegisteredError`. `keycloakSubject` is unique and nullable, and the session's lazy `idToken` is read only when logging out. Offers live as an immutable JSON snapshot on Quote, while filterable summary fields have columns. Money is stored in integer cents. Create a versioned migration for each schema change, with a `down()`, and keep the SQLite file in `data/` outside Git. Migrations are written by hand, so the migrator's snapshot is off. A SQLite table rebuild stays transactional: MikroORM disables foreign keys around it, because dropping a parent table with keys on would cascade-delete its children. Run migrations before starting the app. Admin seeding goes through `AuthService.ensureAdmin`, so it applies the registration rules, is idempotent, and reads credentials from environment variables.

## Server-only code and pages

The composition root, `src/server/*`, the repositories, and the Node infrastructure adapters import `server-only`, so a client component that reaches them fails the build. Node scripts and tests run with `--conditions=react-server` so that guard resolves to its no-op export. Pages call `pageSession()`, which React `cache` deduplicates per render pass. A non-Admin on Admin pages gets `forbidden()` and a real 403 (`experimental.authInterrupts`), and a missing or foreign quote gets `notFound()`. `forbidden.tsx` and `not-found.tsx` stay static because Next.js ships them with every route; `error.tsx` logs the error digest without showing its message.

Pages live in two route groups. `(signed-in)/layout.tsx` renders the header for the session's User, and `(signed-out)/layout.tsx` sends a signed-in User from Login and Register to New quote. The header's current link comes from the URL (`SiteNav`). Layouts do not re-render on every navigation, so each signed-in page still calls `pageSession()` before reading data. The signed-in group has its own header-less `forbidden.tsx` and `not-found.tsx`. There is deliberately no `loading.tsx`: a route fallback starts streaming, which fixes the status at 200 before `forbidden()` or `notFound()` can send a 403 or 404. Links show a pending hint with `useLinkStatus` instead.

## Forms and Server Actions

The browser forms (register, login, logout, new quote) post to Server Actions in `src/server/actions.ts` through `useActionState`, so they also work before JavaScript loads. Server-rendered pages call request-scoped use cases directly. Each action runs inside `withAction`, the counterpart of `withRoute`. It resolves a request scope, maps `ApplicationError` and `ZodError` to the same messages and field errors as the API (`expectedError` from `error-mapping.ts`), logs `action.completed` or `action.failed`, and redirects on success. Every action that needs a User checks the session cookie itself. The JSON API under `/api` remains available to external consumers and integration tests; its routes call the same use cases as the web app. The README records the trade-off against the brief's literal quote-form API wording.

## Request and logging path

`withRoute` creates a request ID, refuses mutating requests whose `Origin` names another host, resolves a request scope, logs completion or failure, and returns a safe error envelope for unexpected failures. Application services receive `LoggerPort` and log meaningful outcomes once. `serverLogger` emits Pino JSON with defensive redaction; `browserLogger` uses the same event and safe-field contract for actionable client errors. Include request ID, route, method, status, duration, and safe error code where relevant. Keep passwords, session tokens, request bodies, and Quote Contact details out of log fields.

The auth and quote use cases, protected routes, and selected responsive pages use these boundaries. The authoritative behavior decisions are linked from [the design decisions](decisions/README.md).
