# Architecture boundaries

GreenQuote uses Next.js App Router for transport and presentation, stateless domain services for validation and pricing rules, application services for use cases, and MikroORM adapters for SQLite. Dependencies point inward:

```text
app routes / server-rendered pages / client components
                     ↓
         application use cases → ports
                     ↓             ↑
              domain model     infrastructure adapters
                                  ↓
                           MikroORM / Pino / Argon2id
```

## Code placement

| Concern | Location | Boundary |
| --- | --- | --- |
| Quote and account input schemas, pricing, and amortization | `src/domain/quote/`, `src/domain/auth/` | Zod validation and pure rules; no HTTP, React, or ORM |
| Register, login, session, and quote use cases | `src/application/` | Constructor-injected ports; coordinates domain and persistence |
| API handlers and pages | `src/app/` | Validate transport, resolve scope, call a use case, map outcome |
| Database entities and repositories | `src/infrastructure/persistence/` | Map records to domain values; no business rules |
| Password hashing and structured logging | `src/infrastructure/` | Implement application ports |
| Object construction and request scope | `src/server/composition-root.ts` | One ORM initialization; forked EntityManager and bound logger per request |

`src/application/ports.ts` defines runtime ports; `src/application/model.ts` defines narrow User, Session, and Quote repository interfaces. The composition root is the only place that selects concrete implementations. Scripts use the same root. Keep the Quote Contact snapshot separate from the authenticated User who owns the Quote.

Quote list use cases request bounded pages and counts through repository ports. Personal pages filter by owner ID; Admin pages resolve matching owner IDs before quote pagination and load owner details only for the current page. `src/application/pagination.ts` owns the shared page size, Zod query schema, and response metadata; page components pass validated URL state into use cases.

`QuoteDomainService` shares the numeric Zod schema and pricing calculation between the New quote preview and quote creation. `AuthDomainService` owns registration and login input parsing. These stateless services are module-level instances injected into application services; the browser bundles its own stateless Quote service instance. Zod schemas throw `ZodError` directly, and `withRoute` maps their field errors to HTTP 422. Login continues to return one generic invalid-credentials response.

`src/server/api-contract.ts` defines Zod response schemas. `src/server/openapi.ts` converts the shared request, query, and response schemas to OpenAPI 3.1 and supplies explicit route, status, and cookie-security metadata. The public `/api/openapi` route serves that module-level document; `/api-docs` renders it with the locally bundled Scalar React reference. Custom Zod refinements remain described in the operation text and covered by behavior tests. A route-coverage test catches undocumented new handlers, while integration tests parse representative real responses with the same response schemas.

## Persistence

MikroORM lists every schema and migration explicitly in `mikro-orm.config.ts`; do not rely on runtime glob discovery in Next.js. The ORM connection, base Pino logger, password hasher, clock, and stateless domain services are shared per process. Each request forks an EntityManager and constructs repositories, application services, and a request-bound logger. Storage uses `User`, `Session`, and `Quote` records. Offers live as an immutable JSON snapshot on Quote, while filterable summary fields have columns. Money is stored in integer cents. Create a versioned migration for each schema change and keep the SQLite file in `data/` outside Git. Run migrations before starting the app. Admin seeding is idempotent and reads credentials from environment variables.

## Request and logging path

`withRoute` creates a request ID, resolves a request scope, logs completion or failure, and returns a safe error envelope for unexpected failures. Application services receive `LoggerPort` and log meaningful outcomes once. `serverLogger` emits Pino JSON with defensive redaction; `browserLogger` uses the same event and safe-field contract for actionable client errors. Include request ID, route, method, status, duration, and safe error code where relevant. Keep passwords, session tokens, request bodies, and Quote Contact details out of log fields.

The auth and quote use cases, protected routes, and selected responsive pages use these boundaries. The authoritative behavior decisions are linked from [the design decisions](decisions/).
