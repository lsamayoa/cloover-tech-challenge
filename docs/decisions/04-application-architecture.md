# Choose application and persistence boundaries
Status: resolved

## Question

Which SQLite ORM and migration workflow should this Next.js/TypeScript submission use? What are the smallest module boundaries for HTTP, auth, quote pricing, persistence, and logging that keep the app conventional, easy to test, and easy to explain live?

## Answer

- Use Next.js App Router and MikroORM with its SQLite driver. Persist `User`, `Session`, and `Quote`. Keep searchable and list-summary Quote fields as columns and store its three immutable Offers as a typed JSON snapshot on the Quote; there is no separate Offer table in this scope.
- Use versioned MikroORM migrations, committed with the code. Provide explicit migrate and idempotent admin-seed scripts for local setup before starting the app. Keep the SQLite database file outside Git. For the Next.js bundle, use explicit entity definitions and table names, register the Migrator, and import migrations explicitly rather than discovering files by glob. Share one ORM initialization per server process and give each request its own entity-manager context.
- Use a small domain-driven structure. The Quote domain model and domain services own quote invariants, risk classification, pricing, and offer calculation without HTTP or ORM dependencies. Application services coordinate registration/login/session operations and quote use cases, authorization, persistence, and result mapping. MikroORM entities and repository implementations live in infrastructure; they map stored data to the domain model. Keep route handlers/controllers focused on transport validation, calling application services, and translating outcomes to the agreed HTTP contract. Keep UI components focused on presentation and user interaction, using the same application operations through server-side entry points.
- Apply inversion of control to dependencies. Define narrow repository, clock, password-hashing, session, and logging ports where services need them; inject implementations through constructors. An explicit server composition root wires MikroORM adapters and the shared logger to application services. Create a request scope for the forked entity manager and request-bound logger, and use the same wiring for routes, server-rendered flows, and seed scripts. Keep domain services independent of the container; entry points resolve a use case and call it.
- Use one structured logging contract and Pino-backed logger across the application. Server route handlers, application services, infrastructure, scripts, and browser code use the same log levels, event names, and safe context fields through runtime-appropriate logger entry points. The server logger emits JSON; the browser logger emits structured objects for actionable client errors. Do not add ad hoc `console.log` paths.
- The shared HTTP wrapper logs request completion and error paths with request ID, method, route, status, duration, and a safe error code. Services log meaningful auth, quote, migration, and seed outcomes once, with request context where available. Log unexpected server errors with a server-side stack while returning a safe API error. Never log passwords, session tokens, request bodies, Quote Contact details, or raw user-supplied objects; redact sensitive fields defensively.

## Context

- Chosen: MikroORM instead of Drizzle; `User`, `Session`, and `Quote` storage with embedded Offers; domain-driven services with thin controllers and components; IoC for dependencies; one structured logger with proper application-wide coverage.
- Implementation guidance: [MikroORM with Next.js](https://mikro-orm.io/docs/usage-with-nextjs), [MikroORM migrations](https://mikro-orm.io/docs/migrations), [Next.js authentication and data access](https://nextjs.org/docs/app/guides/authentication), and [Pino browser logging](https://github.com/pinojs/pino/blob/main/docs/browser.md).

## Comments

- 2026-11-30: The user added inversion of control as a required dependency boundary after the initial architecture decision. This amendment specifies constructor injection and request-scoped composition.
- 2026-11-30: The user moved persistence into each domain. Repository interfaces now sit in `src/domain/<domain>/model.ts`, and MikroORM entities and repositories sit beside them in `src/domain/<domain>/entities.ts` and `repositories.ts`. This replaces the earlier `src/infrastructure/persistence/` placement. Other domain files stay free of ORM imports, and ESLint enforces that boundary.
- 2026-11-30: The user moved `AuthService` (register, login, and session use cases) from `src/application/` into the auth domain at `src/domain/auth/auth-service.ts`. It still receives its ports and repositories through its constructor. `QuoteService` moved the same way, to `src/domain/quote/quote-service.ts`. `src/application/` keeps only shared ports, errors, and pagination.
- 2026-11-30: The user moved the remaining shared ports, errors, and pagination from `src/application/` to `src/domain/shared/`, and `src/application/` was removed. ESLint now rejects domain imports of `src/app`, `src/server`, `src/ui`, and `src/infrastructure`.
- 2026-11-30: `QuoteService` was renamed to `QuoteUseCases` in `src/domain/quote/quote-use-cases.ts` to identify its orchestration role; the shared pure module was renamed `QuoteRules` in `src/domain/quote/rules.ts`.
