import { Migration } from "@mikro-orm/migrations";

export class Migration202611300001 extends Migration {
  override async up(): Promise<void> {
    this.addSql('create table "user_account" ("id" text not null primary key, "full_name" text not null, "email" text not null, "password_hash" text not null, "role" text not null, "created_at" datetime not null);');
    this.addSql('create unique index "user_account_email_unique" on "user_account" ("email");');
    this.addSql('create table "session" ("id" text not null primary key, "user_id" text not null, "token_hash" text not null, "expires_at" datetime not null, "created_at" datetime not null, foreign key ("user_id") references "user_account" ("id") on update cascade on delete cascade);');
    this.addSql('create unique index "session_token_hash_unique" on "session" ("token_hash");');
    this.addSql('create index "session_user_id_index" on "session" ("user_id");');
    this.addSql('create table "quote" ("id" text not null primary key, "owner_id" text not null, "contact_name" text not null, "contact_email" text not null, "contact_address" text not null, "monthly_consumption_kwh" integer not null, "system_size_hundredths_kw" integer not null, "down_payment_cents" integer not null, "system_price_cents" integer not null, "principal_cents" integer not null, "risk_band" text not null, "offers" json not null, "created_at" datetime not null, foreign key ("owner_id") references "user_account" ("id") on update cascade on delete cascade);');
    this.addSql('create index "quote_owner_id_created_at_index" on "quote" ("owner_id", "created_at");');
  }

  override async down(): Promise<void> {
    this.addSql('drop table if exists "quote";');
    this.addSql('drop table if exists "session";');
    this.addSql('drop table if exists "user_account";');
  }
}
