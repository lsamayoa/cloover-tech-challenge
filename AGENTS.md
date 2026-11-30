# Agent guide

Start with [README.md](README.md) for setup and the current implementation state. For a change to domain rules, authentication, persistence, UI flow, or verification, read the relevant record in [docs/decisions](docs/decisions/) before editing. [GLOSSARY.md](GLOSSARY.md) defines the domain words used in code.

For code placement and dependency direction, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Keep domain calculations free of Next.js and MikroORM imports; put use-case coordination in `src/application`; implement ports in `src/infrastructure`; wire them in `src/server/composition-root.ts`. Route handlers and components call use cases and stay thin.

For a changed feature, run `npm run check` and the relevant behavior tests. For a changed schema, add a versioned migration to `migrations/`, list it explicitly in `mikro-orm.config.ts`, and run `npm run db:migrate` against a disposable database. Record intentional trade-offs in the README or the relevant decision record.
