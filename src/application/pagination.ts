import { z } from "zod";

export const QUOTES_PAGE_SIZE = 10;

export const pageNumberSchema = z.string()
  .regex(/^[1-9]\d*$/, "Page must be a positive whole number.")
  .transform(Number)
  .pipe(z.number().int().max(1_000_000));

export const quotePageQuerySchema = z.object({ page: pageNumberSchema });

export function pageMetadata(page: number, total: number) {
  return { page, pageSize: QUOTES_PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / QUOTES_PAGE_SIZE)) };
}
