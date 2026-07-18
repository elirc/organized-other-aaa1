/*
 * What this file does:
 * Exposes the in-memory metrics snapshot for local ops visibility.
 * What calls it:
 * Admin ops dashboards and debugging tools.
 * What it calls:
 * `withAuth` and `src/lib/observability/metrics.ts`.
 * Junior gotcha:
 * Metrics can reveal system shape and load, so access should still be privileged.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { snapshotMetrics } from "@/lib/observability/metrics";

export async function GET(request: NextRequest) {
  return withAuth(request, "ops:read", async () => ok(snapshotMetrics()));
}
