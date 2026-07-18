/*
 * What this file does:
 * Runs or previews tenant retention purges.
 * What calls it:
 * Admin compliance tooling and operational scripts.
 * What it calls:
 * `withAuth`, retention validation, and `src/services/retentionService.ts`.
 * Junior gotcha:
 * Purge endpoints should default to preview behavior unless the caller explicitly opts in.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { runRetentionSchema } from "@/lib/validation/retentionSchemas";
import { runRetentionPurge } from "@/services/retentionService";

export async function POST(request: NextRequest) {
  return withAuth(request, "retention:manage", async (context) => {
    const input = runRetentionSchema.parse(await readJson(request));
    return ok(await runRetentionPurge(context, input));
  });
}
