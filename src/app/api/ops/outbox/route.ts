/*
 * What this file does:
 * Lists outbox/domain-event processing history for the active tenant.
 * What calls it:
 * Admin ops views and support tooling.
 * What it calls:
 * `withAuth` and `src/services/opsService.ts`.
 * Junior gotcha:
 * Outbox state is operational data, but it still reflects customer behavior and must be tenant-scoped.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { listOutboxOperations } from "@/services/opsService";

export async function GET(request: NextRequest) {
  return withAuth(request, "ops:read", async (context) => ok(await listOutboxOperations(context)));
}
