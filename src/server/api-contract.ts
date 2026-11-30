import { z } from "zod";

/** A nonnegative EUR amount with at most two decimals. */
const euros = z.number().nonnegative().multipleOf(0.01);
const riskBand = z.enum(["A", "B", "C"]);

export const publicUserSchema = z.object({
  id: z.uuid(),
  fullName: z.string(),
  email: z.email(),
  role: z.enum(["user", "admin"]),
});

export const quoteSummarySchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  systemSizeKw: z.number().min(0.1).max(30),
  systemPrice: euros,
  riskBand,
});

export const paginationSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.literal(10),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().positive(),
});

export const quoteDetailSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  contact: z.object({ fullName: z.string(), email: z.email(), address: z.string() }),
  inputs: z.object({ monthlyConsumptionKwh: z.number().int().min(0).max(10000), systemSizeKw: z.number().min(0.1).max(30), downPayment: euros }),
  result: z.object({ currency: z.literal("EUR"), systemPrice: euros, principal: euros, riskBand }),
  offers: z.array(z.object({
    termYears: z.union([z.literal(5), z.literal(10), z.literal(15)]),
    apr: z.number().positive().describe("Annual percentage rate, e.g. 6.9 for 6.9%."),
    principalUsed: euros,
    monthlyPayment: euros,
  })).length(3),
});

export const apiResponseSchemas = {
  health: z.object({ status: z.literal("ok") }),
  user: z.object({ user: publicUserSchema }),
  ok: z.object({ ok: z.literal(true) }),
  quote: z.object({ quote: quoteDetailSchema }),
  quotes: z.object({ quotes: z.array(quoteSummarySchema), pagination: paginationSchema }),
  adminQuotes: z.object({ quotes: z.array(quoteSummarySchema.extend({ owner: publicUserSchema })), pagination: paginationSchema }),
  error: z.object({ error: z.object({
    code: z.string(),
    message: z.string(),
    fieldErrors: z.record(z.string(), z.string()).optional(),
  }) }),
} as const;
