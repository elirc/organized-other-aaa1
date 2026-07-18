/*
 * What this file does:
 * Persists deal line items and recalculates the parent deal amount.
 * What calls it:
 * `src/services/dealLineItemService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Updating line items without updating `Deal.amount` corrupts forecasts and approval checks.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type DealLineItemDb = Pick<typeof prisma, "dealLineItem" | "deal">;

export async function listDealLineItems(
  context: AuthContext,
  dealId: string,
  db: DealLineItemDb = prisma
) {
  return db.dealLineItem.findMany({
    where: {
      // Tenant scoping decision: line items expose pricing details and must stay inside tenant.
      ...tenantScope(context),
      dealId
    },
    orderBy: { createdAt: "asc" },
    include: { product: { select: { id: true, name: true, sku: true } } }
  });
}

export async function findDealLineItem(
  context: AuthContext,
  dealId: string,
  lineItemId: string,
  db: DealLineItemDb = prisma
) {
  return db.dealLineItem.findFirst({
    where: {
      id: lineItemId,
      dealId,
      // Tenant scoping decision: nested line item IDs are still globally guessable.
      ...tenantScope(context)
    }
  });
}

export async function createDealLineItem(
  context: AuthContext,
  input: Omit<Prisma.DealLineItemUncheckedCreateInput, "tenantId">,
  db: DealLineItemDb = prisma
) {
  return db.dealLineItem.create({
    data: {
      ...input,
      // Tenant scoping decision: line items inherit tenant from the authenticated request.
      tenantId: context.tenantId
    }
  });
}

export async function updateDealLineItem(
  context: AuthContext,
  lineItemId: string,
  data: Prisma.DealLineItemUncheckedUpdateInput,
  db: DealLineItemDb = prisma
) {
  return db.dealLineItem.updateMany({
    where: {
      id: lineItemId,
      // Tenant scoping decision: updateMany lets the write guard include tenantId.
      ...tenantScope(context)
    },
    data
  });
}

export async function deleteDealLineItem(
  context: AuthContext,
  lineItemId: string,
  db: DealLineItemDb = prisma
) {
  return db.dealLineItem.deleteMany({
    where: {
      id: lineItemId,
      // Tenant scoping decision: deleting a child row still requires tenant scope.
      ...tenantScope(context)
    }
  });
}

export async function recalculateDealAmount(context: AuthContext, dealId: string, db: DealLineItemDb = prisma) {
  const total = await db.dealLineItem.aggregate({
    where: {
      ...tenantScope(context),
      dealId
    },
    _sum: { lineTotal: true }
  });

  const amount = total._sum.lineTotal ?? new Prisma.Decimal(0);
  await db.deal.updateMany({
    where: {
      id: dealId,
      // Tenant scoping decision: parent amount updates are guarded by tenant even inside transactions.
      ...tenantScope(context)
    },
    data: { amount }
  });

  // ⚠️ SENIOR NOTE: Recalculation uses the database sum, not caller-provided totals, to avoid tampered amounts.
  return amount;
}
