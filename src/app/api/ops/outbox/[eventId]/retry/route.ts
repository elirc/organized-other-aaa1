/*
 * What this file does:
 * Requeues a failed outbox event for another worker pass.
 * What calls it:
 * Admin ops tools and support workflows.
 * What it calls:
 * `withAuth` and `src/services/opsService.ts`.
 * Junior gotcha:
 * Retries are writes, not reads, so they deserve their own permission.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { retryOutboxOperation } from "@/services/opsService";

type Params = { params: Promise<{ eventId: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  return withAuth(request, "ops:retry", async (context) => {
    const { eventId } = await params;
    return ok(await retryOutboxOperation(context, eventId));
  });
}
