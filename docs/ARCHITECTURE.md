# Architecture boundaries

GreenQuote uses Next.js App Router for transport and presentation, domain services for pricing rules, application services for use cases, and MikroORM adapters for SQLite. Dependencies point inward:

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
| Quote invariants, risk band, price, and offers | `src/domain/quote/` | Pure TypeScript; no HTTP, React, or ORM |
| Register, login, session, and quote use cases | `src/application/` | Constructor-injected ports; coordinates domain and persistence |
| API handlers and pages | `src/app/` | Validate transport, resolve scope, call a use case, map outcome |
| Database entities and repositories | `src/infrastructure/persistence/` | Map records to domain values; no business rules |
| Password hashing and structured logging | `src/infrastructure/` | Implement application ports |
| Object construction and request scope | `src/server/composition-root.ts` | One ORM initialization; forked EntityManager and bound logger per request |

`src/application/ports.ts` is the shared port surface. Extend it with narrow repository interfaces when implementing use cases. The composition root is the only place that selects concrete implementations. Scripts use the same root. Keep the Quote Contact snapshot separate from the authenticated User who owns the Quote.

## Persistence

MikroORM lists every schema and migration explicitly in `mikro-orm.config.ts`; do not rely on runtime glob discovery in Next.js. Storage uses `User`, `Session`, and `Quote` records. Offers live as an immutable JSON snapshot on Quote, while filterable summary fields have columns. Money is stored in integer cents. Create a versioned migration for each schema change and keep the SQLite file in `data/` outside Git. Run migrations before starting the app. Admin seeding is idempotent and reads credentials from environment variables.

## Request and logging path

`withRoute` creates a request ID, resolves a request scope, logs completion or failure, and returns a safe error envelope for unexpected failures. Application services receive `LoggerPort` and log meaningful outcomes once. `serverLogger` emits Pino JSON with defensive redaction; `browserLogger` uses the same event and safe-field contract for actionable client errors. Include request ID, route, method, status, duration, and safe error code where relevant. Keep passwords, session tokens, request bodies, and Quote Contact details out of log fields.

The current code is a foundation: the health route and database lifecycle run, while auth and quote use cases and the selected UI flow remain to be implemented. The authoritative behavior decisions are linked from [the design decisions](decisions/).
