/*
 * What this file does:
 * Requeues a failed webhook delivery for another send attempt.
 * What calls it:
 * Admin ops tools and support workflows.
 * What it calls:
 * `withAuth` and `src/services/opsService.ts`.
 * Junior gotcha:
 * Manual retries should be auditable because operators can change external side effects.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { retryWebhookOperation } from "@/services/opsService";

type Params = { params: Promise<{ deliveryId: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  return withAuth(request, "ops:retry", async (context) => {
    const { deliveryId } = await params;
    return ok(await retryWebhookOperation(context, deliveryId));
  });
}
