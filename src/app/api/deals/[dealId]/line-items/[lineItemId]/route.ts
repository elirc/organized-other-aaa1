/*
 * What this file does:
 * Exposes update and delete operations for one deal line item.
 * What calls it:
 * Future deal detail UI and REST clients.
 * What it calls:
 * `withAuth`, line item validation, and `src/services/dealLineItemService.ts`.
 * Junior gotcha:
 * Updating a child row by ID alone skips both deal access and tenant boundaries.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { updateDealLineItemSchema } from "@/lib/validation/dealLineItemSchemas";
import * as dealLineItemService from "@/services/dealLineItemService";

type RouteParams = { params: Promise<{ dealId: string; lineItemId: string }> };

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { dealId, lineItemId } = await params;

  return withAuth(request, "deal:update", async (context) => {
    const input = updateDealLineItemSchema.parse(await readJson(request));
    const result = await dealLineItemService.updateDealLineItem(context, dealId, lineItemId, input);
    return ok(result);
  });
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const { dealId, lineItemId } = await params;

  return withAuth(request, "deal:update", async (context) => {
    const result = await dealLineItemService.removeDealLineItem(context, dealId, lineItemId);

    // ⚠️ SENIOR NOTE: Delete is routed through the service so deal amount is recalculated.
    return ok(result);
  });
}
