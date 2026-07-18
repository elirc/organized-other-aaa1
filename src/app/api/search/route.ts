/*
 * What this file does:
 * Exposes the tenant-scoped search read model for leads, contacts, and deals.
 * What calls it:
 * Search UI and external API clients that need cross-entity lookup.
 * What it calls:
 * `withAuth`, search validation, and `src/services/searchIndexService.ts`.
 * Junior gotcha:
 * Search is not a public index; it still has to respect record-level access.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { parseSearchQuery } from "@/lib/validation/searchSchemas";
import { searchEntities } from "@/services/searchIndexService";

export async function GET(request: NextRequest) {
  return withAuth(request, "search:read", async (context) => {
    const query = parseSearchQuery(request.nextUrl.searchParams);
    const results = await searchEntities(context, {
      query: query.q,
      entityType: query.entityType,
      limit: query.limit
    });
    return ok(results);
  });
}
