/*
 * What this file does:
 * Exposes lead list and create endpoints.
 * What calls it:
 * Browser fetches from `src/hooks/useLeads.ts` and external REST clients.
 * What it calls:
 * `withAuth`, lead Zod schemas, and `src/services/leadService.ts`.
 * Junior gotcha:
 * Route handlers should orchestrate boundaries, not contain lead business rules.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { serializeLead, serializeLeadListResult } from "@/lib/serializers/leadSerializer";
import { createLeadSchema, parseLeadListQuery } from "@/lib/validation/leadSchemas";
import * as leadService from "@/services/leadService";

export async function GET(request: NextRequest) {
  return withAuth(request, "lead:read", async (context) => {
    const query = parseLeadListQuery(request.nextUrl.searchParams);
    const result = await leadService.listLeads(context, query);
    return ok(serializeLeadListResult(context, result as never));
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "lead:create", async (context) => {
    const input = createLeadSchema.parse(await readJson(request));
    const lead = await leadService.createLead(context, input);

    // ⚠️ SENIOR NOTE: Authorization is already complete here. The service still owns assignment and audit
    // behavior because those are business rules, not transport concerns.
    return created(serializeLead(context, lead as never));
  });
}
