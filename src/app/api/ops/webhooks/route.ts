/*
 * What this file does:
 * Lists tenant webhook delivery attempts for debugging and replay.
 * What calls it:
 * Admin ops views and integration support tools.
 * What it calls:
 * `withAuth` and `src/services/opsService.ts`.
 * Junior gotcha:
 * Delivery logs include endpoint URLs and payload linkage, so they need the same care as CRM data.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { listWebhookOperations } from "@/services/opsService";

export async function GET(request: NextRequest) {
  return withAuth(request, "ops:read", async (context) => ok(await listWebhookOperations(context)));
}
