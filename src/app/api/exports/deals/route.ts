/*
 * What this file does:
 * Enqueues a deal export job and returns immediately.
 * What calls it:
 * Deal list export button and external REST clients.
 * What it calls:
 * `withAuth`, export Zod schema, and `src/services/exportService.ts`.
 * Junior gotcha:
 * Export endpoints need stricter review than normal reads because they bypass pagination.
 */

import type { NextRequest } from "next/server";
import { accepted } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createDealExportSchema } from "@/lib/validation/exportSchemas";
import { createDealExport } from "@/services/exportService";

export async function POST(request: NextRequest) {
  return withAuth(request, "export:create", async (context) => {
    const input = createDealExportSchema.parse(await readJson(request));
    const job = await createDealExport(context, input);

    // ⚠️ SENIOR NOTE: The response is 202 because the CSV generation happens outside this request.
    return accepted(job);
  });
}
