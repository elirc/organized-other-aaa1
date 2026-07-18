/*
 * What this file does:
 * Lists tenant-scoped import job history for ops/debugging use.
 * What calls it:
 * Admin ops views and operational tooling.
 * What it calls:
 * `withAuth` and `src/services/opsService.ts`.
 * Junior gotcha:
 * Ops endpoints are not platform-global by default; tenant boundaries still apply.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { listImportOperations } from "@/services/opsService";

export async function GET(request: NextRequest) {
  return withAuth(request, "ops:read", async (context) => ok(await listImportOperations(context)));
}
