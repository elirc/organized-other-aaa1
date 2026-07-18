/*
 * What this file does:
 * Exposes the explicit record merge command.
 * What calls it:
 * Future duplicate review UI and external REST clients.
 * What it calls:
 * `withAuth`, merge validation, and `src/services/duplicateService.ts`.
 * Junior gotcha:
 * Merges are destructive workflow commands and should not be hidden inside a generic PATCH endpoint.
 */

import type { NextRequest } from "next/server";
import { created } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { mergeRecordsSchema } from "@/lib/validation/duplicateSchemas";
import { mergeRecords } from "@/services/duplicateService";

export async function POST(request: NextRequest) {
  return withAuth(request, "record:merge", async (context) => {
    const input = mergeRecordsSchema.parse(await readJson(request));
    const result = await mergeRecords(context, input);

    // ⚠️ SENIOR NOTE: The service moves child records in a transaction before soft-deleting the source.
    return created(result);
  });
}
