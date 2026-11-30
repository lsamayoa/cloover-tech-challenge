import { defineEntity, p } from "@mikro-orm/sqlite";
import { USER_ROLES } from "./model";

export const UserSchema = defineEntity({
  name: "User",
  tableName: "user_account",
  properties: {
    id: p.string().primary(),
    fullName: p.string(),
    email: p.string().unique(),
    passwordHash: p.string().hidden().lazy().nullable(),
    keycloakSubject: p.string().hidden().nullable().unique(),
    role: p.enum(USER_ROLES),
    createdAt: p.datetime(),
  },
});

export const SessionSchema = defineEntity({
  name: "Session",
  tableName: "session",
  indexes: [{ name: "session_user_id_index", properties: ["user"] }],
  properties: {
    id: p.string().primary(),
    user: p.manyToOne(UserSchema).deleteRule("cascade").updateRule("cascade"),
    tokenHash: p.string().hidden().unique(),
    idToken: p.text().hidden().lazy().nullable(),
    expiresAt: p.datetime(),
    createdAt: p.datetime(),
  },
});
