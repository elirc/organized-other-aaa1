/*
 * What this file does:
 * Exposes deal list and create endpoints.
 * What calls it:
 * `src/hooks/useDeals.ts`, deal pages, and external REST clients.
 * What it calls:
 * `withAuth`, deal Zod schemas, and `src/services/dealService.ts`.
 * Junior gotcha:
 * Deal creation must not validate pipeline/stage consistency in the route; that belongs in the service.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { serializeDeal, serializeDealListResult } from "@/lib/serializers/dealSerializer";
import { createDealSchema, parseDealListQuery } from "@/lib/validation/dealSchemas";
import * as dealService from "@/services/dealService";

export async function GET(request: NextRequest) {
  return withAuth(request, "deal:read", async (context) => {
    const query = parseDealListQuery(request.nextUrl.searchParams);
    const result = await dealService.listDeals(context, query);
    return ok(serializeDealListResult(context, result as never));
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "deal:create", async (context) => {
    const input = createDealSchema.parse(await readJson(request));
    const deal = await dealService.createDeal(context, input);

    // ⚠️ SENIOR NOTE: The service verifies all related record IDs in the same tenant before this returns 201.
    return created(serializeDeal(context, deal as never));
  });
}
