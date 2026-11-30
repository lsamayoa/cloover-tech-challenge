# GreenQuote

Residential solar financing pre-qualification challenge. The repository has a runnable Next.js/TypeScript foundation, SQLite migrations, admin seeding, and architecture guidance for agent-assisted implementation. Account, quote, and UI features are still to be built.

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

## Project map

- [Agent guide](AGENTS.md) points coding agents to the relevant decisions and checks.
- [Architecture boundaries](docs/ARCHITECTURE.md) explain domain, application, infrastructure, and request composition.
- [Design decisions](docs/decisions/) record the accepted behavior, architecture, flow, and verification decisions. Feature implementation remains ahead.
- [Selected user flows](docs/decisions/user-flows.png) show the chosen desktop and mobile screens.

## Current implementation state

The bootstrap includes explicit MikroORM schemas for User, Session, and Quote, one initial migration, an idempotent Admin seed, a request-scoped composition root, and shared structured logging ports. The home page is a placeholder. API contracts, authentication, pricing, ownership checks, and the selected UI are the next feature work; their accepted rules are in the design decisions.
