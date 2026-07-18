/*
 * What this file does:
 * Exposes deal approval request listing and creation.
 * What calls it:
 * Future deal detail UI and REST clients.
 * What it calls:
 * `withAuth`, approval validation, and `src/services/approvalService.ts`.
 * Junior gotcha:
 * Creating an approval request does not itself approve the close-won transition.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createDealApprovalRequestSchema } from "@/lib/validation/approvalSchemas";
import * as approvalService from "@/services/approvalService";

type RouteParams = { params: Promise<{ dealId: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { dealId } = await params;

  return withAuth(request, "deal:read", async (context) => {
    const approvals = await approvalService.listDealApprovalRequests(context, dealId);
    return ok(approvals);
  });
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { dealId } = await params;

  return withAuth(request, "approval:request", async (context) => {
    const input = createDealApprovalRequestSchema.parse(await readJson(request));
    const approval = await approvalService.createDealApprovalRequest(context, dealId, input);

    // ⚠️ SENIOR NOTE: The service snapshots the deal amount and max discount for stale-approval checks.
    return created(approval);
  });
}
