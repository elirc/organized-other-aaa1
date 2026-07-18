/*
 * What this file does:
 * Exposes forecast totals by forecast category and quota.
 * What calls it:
 * Future forecast dashboard UI and REST clients.
 * What it calls:
 * `withAuth`, forecast query schema, and `src/services/forecastService.ts`.
 * Junior gotcha:
 * Forecast reports must preserve row-level visibility rules even though they return aggregates.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { forecastQuerySchema } from "@/lib/validation/forecastSchemas";
import { forecastSummary } from "@/services/forecastService";

export async function GET(request: NextRequest) {
  return withAuth(request, "forecast:read", async (context) => {
    const query = forecastQuerySchema.parse({
      periodStart: request.nextUrl.searchParams.get("periodStart"),
      periodEnd: request.nextUrl.searchParams.get("periodEnd")
    });
    const result = await forecastSummary(context, query);

    // ⚠️ SENIOR NOTE: The repository applies owner/team visibility before aggregating deal amounts.
    return ok(result);
  });
}
