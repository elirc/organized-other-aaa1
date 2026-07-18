/*
 * What this file does:
 * Serves locally generated CSV export content for the learning app.
 * What calls it:
 * The `downloadUrl` written by `src/lib/jobs/exportQueue.ts`.
 * What it calls:
 * `withAuth` and the export repository.
 * Junior gotcha:
 * Download URLs still need tenant checks; a random job ID must not reveal another tenant's export.
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { notFound } from "@/lib/http/errors";
import { withAuth } from "@/lib/middleware/withAuth";
import { findExportJob } from "@/repositories/exportRepository";

type RouteParams = { params: Promise<{ jobId: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { jobId } = await params;

  return withAuth(request, "export:create", async (context) => {
    const job = await findExportJob(context, jobId);
    const csv = job?.resultData;

    if (!job || !csv) {
      throw notFound("Export not found");
    }

    // ⚠️ SENIOR NOTE: The job lookup is tenant-scoped before returning CSV bytes. Static file hosting would
    // need signed URLs or tenant-aware authorization at the storage boundary.
    return new NextResponse(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="deals-${jobId}.csv"`
      }
    });
  });
}
