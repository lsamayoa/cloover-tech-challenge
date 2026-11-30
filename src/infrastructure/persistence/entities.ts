import { defineEntity, p } from "@mikro-orm/sqlite";

export const UserSchema = defineEntity({
  name: "User",
  tableName: "user_account",
  properties: {
    id: p.string().primary(),
    fullName: p.string(),
    email: p.string().unique(),
    passwordHash: p.string().hidden(),
    role: p.string(),
    createdAt: p.datetime(),
  },
});

export const SessionSchema = defineEntity({
  name: "Session",
  tableName: "session",
  indexes: [{ name: "session_user_id_index", properties: ["userId"] }],
  properties: {
    id: p.string().primary(),
    userId: p.string(),
    tokenHash: p.string().hidden().unique(),
    expiresAt: p.datetime(),
    createdAt: p.datetime(),
  },
});

export const QuoteSchema = defineEntity({
  name: "Quote",
  tableName: "quote",
  indexes: [{ name: "quote_owner_id_created_at_index", properties: ["ownerId", "createdAt"] }],
  properties: {
    id: p.string().primary(),
    ownerId: p.string(),
    contactName: p.string(),
    contactEmail: p.string(),
    contactAddress: p.text(),
    monthlyConsumptionKwh: p.integer(),
    systemSizeHundredthsKw: p.integer(),
    downPaymentCents: p.integer(),
    systemPriceCents: p.integer(),
    principalCents: p.integer(),
    riskBand: p.string(),
    offers: p.json(),
    createdAt: p.datetime(),
  },
});
