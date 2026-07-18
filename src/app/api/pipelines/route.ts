/*
 * What this file does:
 * Exposes tenant pipeline configuration for deal screens.
 * What calls it:
 * Deal creation UI and REST clients.
 * What it calls:
 * `withAuth` and `src/services/pipelineService.ts`.
 * Junior gotcha:
 * Pipeline config is tenant-owned data, not hard-coded global UI state.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { listPipelines } from "@/services/pipelineService";

export async function GET(request: NextRequest) {
  return withAuth(request, "deal:read", async (context) => {
    const pipelines = await listPipelines(context);

    // ⚠️ SENIOR NOTE: The repository scopes by tenant; the route only chooses the permission required to read it.
    return ok(pipelines);
  });
}
