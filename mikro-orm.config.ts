import { defineConfig } from "@mikro-orm/sqlite";
import { Migrator } from "@mikro-orm/migrations";
import { SessionSchema, UserSchema } from "./src/domain/auth/entities";
import { QuoteSchema } from "./src/domain/quote/entities";
import { Migration202611300001 } from "./migrations/Migration202611300001";
import { Migration202611300002 } from "./migrations/Migration202611300002";
import { Migration202611300003 } from "./migrations/Migration202611300003";

export default defineConfig({
  dbName: process.env.DATABASE_URL ?? "./data/greenquote.sqlite",
  entities: [UserSchema, SessionSchema, QuoteSchema],
  extensions: [Migrator],
  // Migrations are written by hand and listed explicitly for bundling; no generator snapshot is needed.
  migrations: { migrationsList: [Migration202611300001, Migration202611300002, Migration202611300003], snapshot: false },
  debug: false,
});
