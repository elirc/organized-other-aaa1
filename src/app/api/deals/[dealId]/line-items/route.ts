/*
 * What this file does:
 * Exposes line item list and create operations for a specific deal.
 * What calls it:
 * Future deal detail UI and REST clients.
 * What it calls:
 * `withAuth`, line item validation, and `src/services/dealLineItemService.ts`.
 * Junior gotcha:
 * A line item POST must recalculate the parent deal amount; it is not just a child insert.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createDealLineItemSchema } from "@/lib/validation/dealLineItemSchemas";
import * as dealLineItemService from "@/services/dealLineItemService";

type RouteParams = { params: Promise<{ dealId: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { dealId } = await params;

  return withAuth(request, "deal:read", async (context) => {
    const items = await dealLineItemService.listDealLineItems(context, dealId);
    return ok(items);
  });
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { dealId } = await params;

  return withAuth(request, "deal:update", async (context) => {
    const input = createDealLineItemSchema.parse(await readJson(request));
    const result = await dealLineItemService.addDealLineItem(context, dealId, input);

    // ⚠️ SENIOR NOTE: The service performs the child insert and parent total update in one transaction.
    return created(result);
  });
}
