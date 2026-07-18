/*
 * What this file does:
 * Exposes versioned lead reads for external API clients.
 * What calls it:
 * API token clients and future public API docs.
 * What it calls:
 * `withAuth`, lead parsing, and lead serializers.
 * Junior gotcha:
 * Versioned routes should reuse service logic instead of forking domain behavior.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { serializeLeadListResult } from "@/lib/serializers/leadSerializer";
import { parseLeadListQuery } from "@/lib/validation/leadSchemas";
import * as leadService from "@/services/leadService";

export async function GET(request: NextRequest) {
  return withAuth(request, "lead:read", async (context) => {
    const query = parseLeadListQuery(request.nextUrl.searchParams);
    const result = await leadService.listLeads(context, query);
    return ok(serializeLeadListResult(context, result as never));
  });
}
