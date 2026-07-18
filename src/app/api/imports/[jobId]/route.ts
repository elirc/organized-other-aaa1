/*
 * What this file does:
 * Returns tenant-scoped import job status and row outcomes.
 * What calls it:
 * Future import progress UI and REST clients.
 * What it calls:
 * `withAuth` and `src/services/importService.ts`.
 * Junior gotcha:
 * Polling endpoints still need tenant checks because job IDs may be exposed in logs.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { getImportJob } from "@/services/importService";

type RouteParams = { params: Promise<{ jobId: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { jobId } = await params;

  return withAuth(request, "import:create", async (context) => {
    const job = await getImportJob(context, jobId);

    // ⚠️ SENIOR NOTE: `findImportJob()` is tenant-scoped before row details are returned.
    return ok(job);
  });
}
