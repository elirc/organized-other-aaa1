/*
 * What this file does:
 * Exposes record-level share creation and listing.
 * What calls it:
 * Future record detail UI and external REST clients.
 * What it calls:
 * `withAuth`, record share validation schemas, and `src/services/recordShareService.ts`.
 * Junior gotcha:
 * Sharing cannot be a generic JSON write because it changes who can see tenant records.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createRecordShareSchema, recordShareListQuerySchema } from "@/lib/validation/recordShareSchemas";
import * as recordShareService from "@/services/recordShareService";

export async function GET(request: NextRequest) {
  return withAuth(request, "record:share", async (context) => {
    const query = recordShareListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    const shares = await recordShareService.getRecordShares(context, query);
    return ok(shares);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "record:share", async (context) => {
    const input = createRecordShareSchema.parse(await readJson(request));
    const share = await recordShareService.shareRecord(context, input);

    // ⚠️ SENIOR NOTE: The service verifies both record WRITE access and recipient tenant membership.
    return created(share);
  });
}
