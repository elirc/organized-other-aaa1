/*
 * What this file does:
 * Exposes versioned deal reads for external API clients.
 * What calls it:
 * API token clients and future public API docs.
 * What it calls:
 * `withAuth`, deal parsing, and deal serializers.
 * Junior gotcha:
 * Versioned API routes should reuse the same repository-backed visibility rules as the app.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { serializeDealListResult } from "@/lib/serializers/dealSerializer";
import { parseDealListQuery } from "@/lib/validation/dealSchemas";
import * as dealService from "@/services/dealService";

export async function GET(request: NextRequest) {
  return withAuth(request, "deal:read", async (context) => {
    const query = parseDealListQuery(request.nextUrl.searchParams);
    const result = await dealService.listDeals(context, query);
    return ok(serializeDealListResult(context, result as never));
  });
}
