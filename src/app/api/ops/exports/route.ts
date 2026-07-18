/*
 * What this file does:
 * Lists tenant-scoped export job history for ops/debugging use.
 * What calls it:
 * Admin ops views and operational tooling.
 * What it calls:
 * `withAuth` and `src/services/opsService.ts`.
 * Junior gotcha:
 * Export ops data often contains filters and result metadata that should not leak outside the tenant.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { listExportOperations } from "@/services/opsService";

export async function GET(request: NextRequest) {
  return withAuth(request, "ops:read", async (context) => ok(await listExportOperations(context)));
}
