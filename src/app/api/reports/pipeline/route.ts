/*
 * What this file does:
 * Exposes a tenant-scoped weighted pipeline report.
 * What calls it:
 * Dashboard UI and external reporting clients.
 * What it calls:
 * `withAuth`, filter validation, and `src/services/reportService.ts`.
 * Junior gotcha:
 * Reporting endpoints often become accidental permission bypasses because they feel read-only.
 */

import { EntityType } from "@prisma/client";
import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { parseFiltersForEntity } from "@/lib/validation/filterSchemas";
import { pipelineReport } from "@/services/reportService";

export async function GET(request: NextRequest) {
  return withAuth(request, "report:read", async (context) => {
    const filters = parseFiltersForEntity(EntityType.DEAL, request.nextUrl.searchParams.get("filters"));
    const report = await pipelineReport(context, {
      pipelineId: request.nextUrl.searchParams.get("pipelineId") ?? undefined,
      search: request.nextUrl.searchParams.get("search") ?? undefined,
      filters
    });

    // ⚠️ SENIOR NOTE: Report filters use the deal allowlist so reports cannot query fields hidden from lists.
    return ok(report);
  });
}
