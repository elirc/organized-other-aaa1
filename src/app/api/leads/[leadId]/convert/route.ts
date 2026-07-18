/*
 * What this file does:
 * Exposes the lead conversion workflow endpoint.
 * What calls it:
 * Future lead detail UI and external REST clients.
 * What it calls:
 * `withAuth`, `convertLeadSchema`, and `src/services/leadConversionService.ts`.
 * Junior gotcha:
 * Lead conversion is not a generic lead update; it spans lead, contact, deal, conversion history, and audit.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { convertLeadSchema } from "@/lib/validation/leadConversionSchemas";
import { convertLead } from "@/services/leadConversionService";

type RouteParams = { params: Promise<{ leadId: string }> };

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { leadId } = await params;

  return withAuth(request, "lead:convert", async (context) => {
    const input = convertLeadSchema.parse(await readJson(request));
    const result = await convertLead(context, leadId, input);

    // ⚠️ SENIOR NOTE: The service wraps conversion in one transaction; this route only owns HTTP concerns.
    return ok(result);
  });
}
