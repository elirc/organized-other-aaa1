/*
 * What this file does:
 * Defines product catalog and deal line item input schemas.
 * What calls it:
 * Product and deal line item API routes plus services.
 * What it calls:
 * Zod coercion for numeric request fields.
 * Junior gotcha:
 * Money-like values from JSON are untrusted strings until validation coerces and bounds them.
 */

import { z } from "zod";

export const createProductSchema = z.object({
  sku: z.string().trim().min(1).max(80).optional(),
  name: z.string().trim().min(1).max(160),
  unitPrice: z.coerce.number().nonnegative().max(500_000_000),
  isActive: z.boolean().default(true)
});

export const createDealLineItemSchema = z.object({
  productId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  quantity: z.coerce.number().positive().max(1_000_000),
  unitPrice: z.coerce.number().nonnegative().max(500_000_000).optional(),
  discountPercent: z.coerce.number().min(0).max(100).default(0)
});

export const updateDealLineItemSchema = z.object({
  productId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  quantity: z.coerce.number().positive().max(1_000_000).optional(),
  unitPrice: z.coerce.number().nonnegative().max(500_000_000).optional(),
  discountPercent: z.coerce.number().min(0).max(100).optional()
});

// ⚠️ SENIOR NOTE: `name` and `unitPrice` may be omitted only when the service can copy them from a product.
