/*
 * What this file does:
 * Exposes the deal stage transition endpoint.
 * What calls it:
 * `src/hooks/useDealStageMutation.ts` and external REST clients.
 * What it calls:
 * `withAuth`, `moveDealStageSchema`, and `src/services/dealService.ts`.
 * Junior gotcha:
 * This is a workflow transition, not a generic PATCH; it needs explicit state rules.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { moveDealStageSchema } from "@/lib/validation/dealSchemas";
import { moveDealToStage } from "@/services/dealService";

type RouteParams = { params: Promise<{ dealId: string }> };

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { dealId } = await params;

  return withAuth(request, "deal:transition", async (context) => {
    const input = moveDealStageSchema.parse(await readJson(request));
    const deal = await moveDealToStage(context, dealId, input);

    // ⚠️ SENIOR NOTE: A dedicated transition endpoint makes invalid closed-deal moves testable and reviewable.
    return ok(deal);
  });
}
