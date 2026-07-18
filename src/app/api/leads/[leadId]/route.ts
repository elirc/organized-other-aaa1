/*
 * What this file does:
 * Exposes lead-level operations that target a specific lead.
 * What calls it:
 * Future lead detail UI and REST clients.
 * What it calls:
 * `withAuth` and `src/services/leadService.ts`.
 * Junior gotcha:
 * Delete should be a soft-delete workflow with audit, not a hard Prisma delete.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { deleteLead } from "@/services/leadService";

type RouteParams = { params: Promise<{ leadId: string }> };

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const { leadId } = await params;

  return withAuth(request, "lead:delete", async (context) => {
    const result = await deleteLead(context, leadId);

    // ⚠️ SENIOR NOTE: Delete permission is separate from update permission because it changes reporting history.
    return ok(result);
  });
}
