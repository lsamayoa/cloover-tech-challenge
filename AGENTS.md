# Agent guide

Start with [README.md](README.md) for setup and the current implementation state. For a change to domain rules, authentication, persistence, UI flow, or verification, read the relevant record in [docs/decisions](docs/decisions/README.md) before editing. [GLOSSARY.md](GLOSSARY.md) defines the domain words used in code.

For code placement, validation, and dependency lifetimes, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Keep each domain's persistence with that domain: repository interfaces in `src/domain/<domain>/model.ts` and MikroORM entities and repositories in `src/domain/<domain>/entities.ts` and `src/domain/<domain>/repositories.ts`. Use cases also live with their domain: `AuthService` in `src/domain/auth/auth-service.ts` and `QuoteUseCases` in `src/domain/quote/quote-use-cases.ts`. Shared validation, pricing, and amortization logic lives in `QuoteRules` at `src/domain/quote/rules.ts`. Keep the rest of the domain free of Next.js and MikroORM imports. Shared ports, errors, and pagination live in `src/domain/shared/`, and domain code imports nothing from outer layers. Implement runtime ports such as logging and hashing in `src/infrastructure`; wire them in `src/server/composition-root.ts`. Route handlers and components call use cases and stay thin. Server modules import `server-only`; run any new Node entry point with `--conditions=react-server`, as the npm scripts do.

For a changed feature, run `npm run check` and the relevant behavior tests. For a changed schema, add a versioned migration to `migrations/`, list it explicitly in `mikro-orm.config.ts`, give it a `down()`, and run `npm test`: the migration test fails if entity metadata and the migrated schema drift apart. Record intentional trade-offs in the README or the relevant decision record.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
