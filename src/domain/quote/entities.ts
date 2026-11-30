import { defineEntity, p } from "@mikro-orm/sqlite";
import { UserSchema } from "../auth/entities";
import { RISK_BANDS, type QuoteOffers } from "./model";

export const QuoteSchema = defineEntity({
  name: "Quote",
  tableName: "quote",
  indexes: [{ name: "quote_owner_id_created_at_index", properties: ["owner", "createdAt"] }],
  properties: {
    id: p.string().primary(),
    // The (owner, createdAt) index already serves owner lookups, so skip the default single-column one.
    owner: p.manyToOne(UserSchema).deleteRule("cascade").updateRule("cascade").index(false),
    contactName: p.string(),
    contactEmail: p.string(),
    contactAddress: p.text(),
    monthlyConsumptionKwh: p.integer(),
    systemSizeHundredthsKw: p.integer(),
    downPaymentCents: p.integer(),
    systemPriceCents: p.integer(),
    principalCents: p.integer(),
    riskBand: p.enum(RISK_BANDS),
    offers: p.json<QuoteOffers>(),
    createdAt: p.datetime(),
  },
});
