/*
 * What this file does:
 * Owns deal line item mutations and parent deal amount recalculation.
 * What calls it:
 * Deal line item API routes.
 * What it calls:
 * Deal, product, line item, audit repositories, and the search index service inside Prisma transactions.
 * Junior gotcha:
 * Line item writes must be transactional with `Deal.amount` updates or forecasts become stale.
 */

import { DealStatus, EntityType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { badRequest, conflict, notFound } from "@/lib/http/errors";
import { createDealLineItemSchema, updateDealLineItemSchema } from "@/lib/validation/dealLineItemSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as dealLineItemRepository from "@/repositories/dealLineItemRepository";
import * as dealRepository from "@/repositories/dealRepository";
import { findProductInTenant } from "@/repositories/productRepository";
import { syncDealSearchDocument } from "@/services/searchIndexService";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateDealLineItemInput = z.infer<typeof createDealLineItemSchema>;
export type UpdateDealLineItemInput = z.infer<typeof updateDealLineItemSchema>;

type ExistingLineItem = {
  name: string;
  productId: string | null;
  quantity: Prisma.Decimal | number | string;
  unitPrice: Prisma.Decimal | number | string;
  discountPercent: Prisma.Decimal | number | string;
};

export function calculateLineTotal(quantity: number, unitPrice: number, discountPercent: number) {
  const discounted = quantity * unitPrice * (1 - discountPercent / 100);
  return Number(discounted.toFixed(2));
}

export async function listDealLineItems(context: AuthContext, dealId: string) {
  const deal = await dealRepository.findDealForAccess(context, dealId);
  if (!deal) {
    throw notFound("Deal not found");
  }

  return dealLineItemRepository.listDealLineItems(context, dealId);
}

export async function addDealLineItem(context: AuthContext, dealId: string, input: CreateDealLineItemInput) {
  return prisma.$transaction(async (tx) => {
    const deal = await dealRepository.findDealForUpdate(context, dealId, tx);
    assertDealCanEditLineItems(deal);

    const values = await resolveLineItemValues(context, input, undefined, tx);
    const item = await dealLineItemRepository.createDealLineItem(
      context,
      {
        dealId,
        ...values,
        lineTotal: calculateLineTotal(values.quantity, values.unitPrice, values.discountPercent)
      },
      tx
    );
    const dealAmount = await dealLineItemRepository.recalculateDealAmount(context, dealId, tx);

    await writeAuditLog(
      context,
      {
        action: "deal.line_item_added",
        entityType: EntityType.DEAL,
        entityId: dealId,
        after: item,
        metadata: { dealAmount: dealAmount.toString() }
      },
      tx
    );

    await syncDealSearchDocument(
      context,
      {
        id: deal.id,
        ownerId: deal.ownerId,
        name: deal.name,
        status: deal.status,
        forecastCategory: deal.forecastCategory,
        expectedCloseDate: deal.expectedCloseDate,
        amount: dealAmount
      },
      tx as never
    );

    // ⚠️ SENIOR NOTE: The parent amount is recalculated in the same transaction as the child insert.
    return { item, dealAmount: dealAmount.toString() };
  });
}

export async function updateDealLineItem(
  context: AuthContext,
  dealId: string,
  lineItemId: string,
  input: UpdateDealLineItemInput
) {
  return prisma.$transaction(async (tx) => {
    const deal = await dealRepository.findDealForUpdate(context, dealId, tx);
    assertDealCanEditLineItems(deal);

    const existing = await dealLineItemRepository.findDealLineItem(context, dealId, lineItemId, tx);
    if (!existing) {
      throw notFound("Deal line item not found");
    }

    const values = await resolveLineItemValues(context, input, existing, tx);
    await dealLineItemRepository.updateDealLineItem(
      context,
      lineItemId,
      {
        ...values,
        lineTotal: calculateLineTotal(values.quantity, values.unitPrice, values.discountPercent)
      },
      tx
    );
    const dealAmount = await dealLineItemRepository.recalculateDealAmount(context, dealId, tx);

    await writeAuditLog(
      context,
      {
        action: "deal.line_item_updated",
        entityType: EntityType.DEAL,
        entityId: dealId,
        before: existing,
        after: { lineItemId, ...values, dealAmount: dealAmount.toString() }
      },
      tx
    );

    await syncDealSearchDocument(
      context,
      {
        id: deal.id,
        ownerId: deal.ownerId,
        name: deal.name,
        status: deal.status,
        forecastCategory: deal.forecastCategory,
        expectedCloseDate: deal.expectedCloseDate,
        amount: dealAmount
      },
      tx as never
    );

    return { id: lineItemId, dealAmount: dealAmount.toString(), updated: true };
  });
}

export async function removeDealLineItem(context: AuthContext, dealId: string, lineItemId: string) {
  return prisma.$transaction(async (tx) => {
    const deal = await dealRepository.findDealForUpdate(context, dealId, tx);
    assertDealCanEditLineItems(deal);

    const existing = await dealLineItemRepository.findDealLineItem(context, dealId, lineItemId, tx);
    if (!existing) {
      throw notFound("Deal line item not found");
    }

    await dealLineItemRepository.deleteDealLineItem(context, lineItemId, tx);
    const dealAmount = await dealLineItemRepository.recalculateDealAmount(context, dealId, tx);

    await writeAuditLog(
      context,
      {
        action: "deal.line_item_deleted",
        entityType: EntityType.DEAL,
        entityId: dealId,
        before: existing,
        after: { dealAmount: dealAmount.toString() }
      },
      tx
    );

    await syncDealSearchDocument(
      context,
      {
        id: deal.id,
        ownerId: deal.ownerId,
        name: deal.name,
        status: deal.status,
        forecastCategory: deal.forecastCategory,
        expectedCloseDate: deal.expectedCloseDate,
        amount: dealAmount
      },
      tx as never
    );

    return { id: lineItemId, deleted: true, dealAmount: dealAmount.toString() };
  });
}

function assertDealCanEditLineItems<T extends { status: DealStatus }>(deal: T | null): asserts deal is T {
  if (!deal) {
    throw notFound("Deal not found");
  }

  if (deal.status !== DealStatus.OPEN) {
    throw conflict("Closed deals cannot change line items");
  }
}

async function resolveLineItemValues(
  context: AuthContext,
  input: Partial<CreateDealLineItemInput & UpdateDealLineItemInput>,
  existing?: ExistingLineItem,
  db: Pick<typeof prisma, "product"> = prisma
) {
  const product = input.productId ? await findProductInTenant(context, input.productId, db) : undefined;
  if (input.productId && !product) {
    throw notFound("Product not found");
  }

  const name = input.name ?? product?.name ?? existing?.name;
  const unitPrice = input.unitPrice ?? (product ? Number(product.unitPrice) : undefined) ?? numberFrom(existing?.unitPrice);
  const quantity = input.quantity ?? numberFrom(existing?.quantity);
  const discountPercent = input.discountPercent ?? numberFrom(existing?.discountPercent) ?? 0;

  if (!name) {
    throw badRequest("Line item name is required when no product is provided");
  }

  if (unitPrice === undefined) {
    throw badRequest("Line item unitPrice is required when no product is provided");
  }

  if (quantity === undefined) {
    throw badRequest("Line item quantity is required");
  }

  return {
    productId: input.productId ?? existing?.productId ?? undefined,
    name,
    quantity,
    unitPrice,
    discountPercent
  };
}

function numberFrom(value: ExistingLineItem[keyof ExistingLineItem] | undefined) {
  return value === undefined || value === null ? undefined : Number(value);
}
