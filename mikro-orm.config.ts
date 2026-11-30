import { defineConfig } from "@mikro-orm/sqlite";
import { Migrator } from "@mikro-orm/migrations";
import { UserSchema, SessionSchema, QuoteSchema } from "./src/infrastructure/persistence/entities";
import { Migration202611300001 } from "./migrations/Migration202611300001";

export default defineConfig({
  dbName: process.env.DATABASE_URL ?? "./data/greenquote.sqlite",
  entities: [UserSchema, SessionSchema, QuoteSchema],
  extensions: [Migrator],
  migrations: { migrationsList: [Migration202611300001] },
  debug: false,
});
