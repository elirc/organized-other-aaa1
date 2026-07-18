/*
 * What this file does:
 * Exposes duplicate candidate search for CRM records.
 * What calls it:
 * Future duplicate review UI and external REST clients.
 * What it calls:
 * `withAuth`, duplicate search validation, and `src/services/duplicateService.ts`.
 * Junior gotcha:
 * Duplicate detection is a read workflow; merge remains a separate explicit command.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { duplicateSearchQuerySchema } from "@/lib/validation/duplicateSchemas";
import { searchDuplicates } from "@/services/duplicateService";

export async function GET(request: NextRequest) {
  return withAuth(request, "contact:read", async (context) => {
    const query = duplicateSearchQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    const result = await searchDuplicates(context, query);

    // ⚠️ SENIOR NOTE: This endpoint returns candidates, not an automatic merge decision.
    return ok(result);
  });
}
