/*
 * What this file does:
 * Owns product catalog creation and listing for deal line items.
 * What calls it:
 * `src/app/api/products/route.ts`.
 * What it calls:
 * Product and audit repositories.
 * Junior gotcha:
 * A product catalog belongs to one tenant; product IDs cannot be reused across tenants.
 */

import { createProductSchema } from "@/lib/validation/dealLineItemSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as productRepository from "@/repositories/productRepository";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateProductInput = z.infer<typeof createProductSchema>;

export async function listProducts(context: AuthContext) {
  return productRepository.listProducts(context);
}

export async function createProduct(context: AuthContext, input: CreateProductInput) {
  const product = await productRepository.createProduct(context, input);

  await writeAuditLog(context, {
    action: "product.created",
    metadata: { productId: product.id, sku: product.sku, name: product.name }
  });

  // ⚠️ SENIOR NOTE: Audit log does not use EntityType here because product catalog is not a CRM activity parent.
  return product;
}
