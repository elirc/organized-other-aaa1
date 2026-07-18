/*
 * What this file does:
 * Exposes retention-hold listing and upsert behavior.
 * What calls it:
 * Admin compliance tooling.
 * What it calls:
 * `withAuth`, retention validation, and `src/services/retentionService.ts`.
 * Junior gotcha:
 * Legal/retention controls belong on the server because they directly affect destructive operations later.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createRetentionHoldSchema } from "@/lib/validation/retentionSchemas";
import { createTenantRetentionHold, listTenantRetentionHolds } from "@/services/retentionService";

export async function GET(request: NextRequest) {
  return withAuth(request, "retention:manage", async (context) => ok(await listTenantRetentionHolds(context)));
}

export async function POST(request: NextRequest) {
  return withAuth(request, "retention:manage", async (context) => {
    const input = createRetentionHoldSchema.parse(await readJson(request));
    return created(await createTenantRetentionHold(context, input));
  });
}
