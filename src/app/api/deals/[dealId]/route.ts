/*
 * What this file does:
 * Exposes deal-level operations that target a specific deal.
 * What calls it:
 * Future deal detail UI and REST clients.
 * What it calls:
 * `withAuth` and `src/services/dealService.ts`.
 * Junior gotcha:
 * Deleting revenue records needs audit and soft-delete semantics.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { deleteDeal } from "@/services/dealService";

type RouteParams = { params: Promise<{ dealId: string }> };

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const { dealId } = await params;

  return withAuth(request, "deal:delete", async (context) => {
    const result = await deleteDeal(context, dealId);

    // ⚠️ SENIOR NOTE: The service logs before/after audit data because deleted deals leave normal list views.
    return ok(result);
  });
}
