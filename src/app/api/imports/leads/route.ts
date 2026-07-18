/*
 * What this file does:
 * Enqueues a lead CSV import job.
 * What calls it:
 * Future import UI and REST clients.
 * What it calls:
 * `withAuth`, import Zod schema, and `src/services/importService.ts`.
 * Junior gotcha:
 * Import endpoints need job records and row errors; returning only "success" hides partial failures.
 */

import type { NextRequest } from "next/server";
import { accepted } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createLeadImportSchema } from "@/lib/validation/importSchemas";
import { createLeadImport } from "@/services/importService";

export async function POST(request: NextRequest) {
  return withAuth(request, "import:create", async (context) => {
    const input = createLeadImportSchema.parse(await readJson(request));
    const job = await createLeadImport(context, input);

    // ⚠️ SENIOR NOTE: 202 tells the client row processing happens asynchronously.
    return accepted(job);
  });
}
