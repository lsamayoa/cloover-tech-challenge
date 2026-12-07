# syntax=docker/dockerfile:1.7
# Three targets from one build:
#   runtime  the web server (default), a standalone Next.js bundle run as a non-root user
#   migrate  a one-off job that applies migrations and seeds the Admin (a Cloud Run Job in production)
# Native modules (argon2, better-sqlite3) may compile from source, so only the deps stage carries a toolchain;
# the runtime copies the built glibc binaries, hence Debian slim on both sides rather than Alpine.

FROM node:22.17-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build

FROM deps AS migrate
ENV NODE_ENV=production
COPY src ./src
COPY scripts ./scripts
COPY migrations ./migrations
# tsx reads the `@/*` path alias from tsconfig.json.
COPY mikro-orm.config.ts tsconfig.json ./
RUN mkdir -p /app/data && chown node:node /app/data
USER node
CMD ["sh", "-c", "node --conditions=react-server --import tsx scripts/migrate.ts && node --conditions=react-server --import tsx scripts/seed-admin.ts"]

FROM node:22.17-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server.js"]
