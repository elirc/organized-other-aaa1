/*
 * What this file does:
 * Marks one current-user notification as read.
 * What calls it:
 * Notification center UI.
 * What it calls:
 * `withAuth` and `src/services/notificationService.ts`.
 * Junior gotcha:
 * Read state is a write and still needs server-side user scoping.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { markUserNotificationRead } from "@/services/notificationService";

type RouteParams = { params: Promise<{ notificationId: string }> };

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { notificationId } = await params;

  return withAuth(request, "notification:read", async (context) => {
    const result = await markUserNotificationRead(context, notificationId);
    return ok(result);
  });
}
