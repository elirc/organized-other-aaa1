/*
 * What this file does:
 * Owns tenant-scoped product catalog reads and writes for deal line items.
 * What calls it:
 * `src/services/productService.ts` and `src/services/dealLineItemService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Product IDs must be tenant-checked before copying prices into deal line items.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type ProductDb = Pick<typeof prisma, "product">;

export async function listProducts(context: AuthContext, db: ProductDb = prisma) {
  return db.product.findMany({
    where: {
      // Tenant scoping decision: product catalogs are tenant-specific commercial data.
      ...tenantScope(context),
      deletedAt: null
    },
    orderBy: { name: "asc" }
  });
}

export async function createProduct(
  context: AuthContext,
  input: Omit<Prisma.ProductUncheckedCreateInput, "tenantId">,
  db: ProductDb = prisma
) {
  return db.product.create({
    data: {
      ...input,
      // Tenant scoping decision: tenantId is injected so clients cannot create global catalog rows.
      tenantId: context.tenantId
    }
  });
}

export async function findProductInTenant(context: AuthContext, productId: string, db: ProductDb = prisma) {
  return db.product.findFirst({
    where: {
      id: productId,
      // Tenant scoping decision: deal line items may only use products from the active tenant.
      ...tenantScope(context),
      deletedAt: null,
      isActive: true
    }
  });
}

// ⚠️ SENIOR NOTE: Product price is copied to line items. Future price changes must not rewrite historical deals.
