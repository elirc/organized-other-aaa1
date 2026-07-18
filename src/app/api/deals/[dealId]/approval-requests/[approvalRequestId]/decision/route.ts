/*
 * What this file does:
 * Exposes the approval decision command for a deal approval request.
 * What calls it:
 * Future approval queue UI and REST clients.
 * What it calls:
 * `withAuth`, decision validation, and `src/services/approvalService.ts`.
 * Junior gotcha:
 * Approval decisions are workflow transitions; do not implement them as generic request updates.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { decideDealApprovalRequestSchema } from "@/lib/validation/approvalSchemas";
import * as approvalService from "@/services/approvalService";

type RouteParams = { params: Promise<{ dealId: string; approvalRequestId: string }> };

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { dealId, approvalRequestId } = await params;

  return withAuth(request, "approval:decide", async (context) => {
    const input = decideDealApprovalRequestSchema.parse(await readJson(request));
    const result = await approvalService.decideDealApprovalRequest(context, dealId, approvalRequestId, input);

    // ⚠️ SENIOR NOTE: Decision permission is checked before the body is parsed by `withAuth`.
    return ok(result);
  });
}
