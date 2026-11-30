import { Migration } from "@mikro-orm/migrations";

/**
 * Adds CHECK constraints for `user_account.role` and `quote.risk_band`, which now map to enum properties.
 *
 * SQLite cannot add a constraint in place, so each table is rebuilt. Dropping a parent table runs an implicit
 * DELETE, and with foreign keys on, `ON DELETE CASCADE` would erase every session and quote. MikroORM's migrator
 * turns foreign keys off around a transactional SQLite migration (the pragma is ignored inside a transaction) and
 * fails it if the rebuild leaves rows that violate a foreign key. `migrations.test.ts` checks rows survive.
 */
const rebuild = (table: string, createSql: string, columns: string, indexes: string[]) => [
  createSql.replace(`create table "${table}"`, `create table "${table}__rebuild"`),
  `insert into "${table}__rebuild" (${columns}) select ${columns} from "${table}";`,
  `drop table "${table}";`,
  `alter table "${table}__rebuild" rename to "${table}";`,
  ...indexes,
];

const userColumns = '"id", "full_name", "email", "password_hash", "role", "created_at"';
const quoteColumns = '"id", "owner_id", "contact_name", "contact_email", "contact_address", "monthly_consumption_kwh", "system_size_hundredths_kw", "down_payment_cents", "system_price_cents", "principal_cents", "risk_band", "offers", "created_at"';
const userIndexes = ['create unique index "user_account_email_unique" on "user_account" ("email");'];
const quoteIndexes = ['create index "quote_owner_id_created_at_index" on "quote" ("owner_id", "created_at");'];

const userTable = (role: string) => `create table "user_account" ("id" text not null primary key, "full_name" text not null, "email" text not null, "password_hash" text not null, ${role}, "created_at" datetime not null);`;
const quoteTable = (riskBand: string) => `create table "quote" ("id" text not null primary key, "owner_id" text not null, "contact_name" text not null, "contact_email" text not null, "contact_address" text not null, "monthly_consumption_kwh" integer not null, "system_size_hundredths_kw" integer not null, "down_payment_cents" integer not null, "system_price_cents" integer not null, "principal_cents" integer not null, ${riskBand}, "offers" json not null, "created_at" datetime not null, constraint "quote_owner_id_foreign" foreign key ("owner_id") references "user_account" ("id") on update cascade on delete cascade);`;

export class Migration202611300002 extends Migration {
  override up(): void {
    this.rebuildAll(
      userTable(`"role" text check ("role" in ('user', 'admin')) not null`),
      quoteTable(`"risk_band" text check ("risk_band" in ('A', 'B', 'C')) not null`),
    );
  }

  override down(): void {
    this.rebuildAll(userTable(`"role" text not null`), quoteTable(`"risk_band" text not null`));
  }

  private rebuildAll(userSql: string, quoteSql: string): void {
    for (const statement of [
      ...rebuild("user_account", userSql, userColumns, userIndexes),
      ...rebuild("quote", quoteSql, quoteColumns, quoteIndexes),
    ]) this.addSql(statement);
  }
}
