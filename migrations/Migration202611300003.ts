import { Migration } from "@mikro-orm/migrations";

/**
 * Adds Keycloak sign-in: `user_account.keycloak_subject` links a User to a Keycloak identity, `password_hash`
 * becomes optional for Keycloak-only Users, and `session.id_token` lets logout end the Keycloak session.
 *
 * SQLite cannot drop NOT NULL in place, so `user_account` is rebuilt the same way as in Migration202611300002:
 * MikroORM turns foreign keys off around this transactional migration, so dropping the old table does not
 * cascade into sessions and quotes. `down()` fails, and rolls back, while any Keycloak-only User has no password.
 */
const userTable = (table: string, passwordHash: string, keycloakSubject: string) =>
  `create table "${table}" ("id" text not null primary key, "full_name" text not null, "email" text not null, ${passwordHash}, "role" text check ("role" in ('user', 'admin')) not null, "created_at" datetime not null${keycloakSubject});`;
const baseColumns = '"id", "full_name", "email", "password_hash", "role", "created_at"';

export class Migration202611300003 extends Migration {
  override up(): void {
    this.rebuildUsers('"password_hash" text null', ', "keycloak_subject" text null');
    this.addSql('create unique index "user_account_keycloak_subject_unique" on "user_account" ("keycloak_subject");');
    this.addSql('alter table "session" add column "id_token" text null;');
  }

  override down(): void {
    this.addSql('alter table "session" drop column "id_token";');
    this.rebuildUsers('"password_hash" text not null', "");
  }

  private rebuildUsers(passwordHash: string, keycloakSubject: string): void {
    for (const statement of [
      userTable("user_account__rebuild", passwordHash, keycloakSubject),
      `insert into "user_account__rebuild" (${baseColumns}) select ${baseColumns} from "user_account";`,
      'drop table "user_account";',
      'alter table "user_account__rebuild" rename to "user_account";',
      'create unique index "user_account_email_unique" on "user_account" ("email");',
    ]) this.addSql(statement);
  }
}
