/*
 * What this file does:
 * Exposes record-share revocation.
 * What calls it:
 * Record detail UI and admin cleanup workflows.
 * What it calls:
 * `withAuth` and `src/services/recordShareService.ts`.
 * Junior gotcha:
 * Revoking a share is a write to authorization data, so it must be audited like any other permission change.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { revokeRecordShare } from "@/services/recordShareService";

type RouteParams = { params: Promise<{ shareId: string }> };

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const { shareId } = await params;

  return withAuth(request, "record:share", async (context) => {
    const result = await revokeRecordShare(context, shareId);
    return ok(result);
  });
}
