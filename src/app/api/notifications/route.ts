/*
 * What this file does:
 * Exposes current-user notification listing.
 * What calls it:
 * Notification center UI and REST clients.
 * What it calls:
 * `withAuth`, notification validation, and `src/services/notificationService.ts`.
 * Junior gotcha:
 * Notifications are per-user state, so the route should not accept a userId query parameter.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { notificationListQuerySchema } from "@/lib/validation/notificationSchemas";
import { listUserNotifications } from "@/services/notificationService";

export async function GET(request: NextRequest) {
  return withAuth(request, "notification:read", async (context) => {
    const query = notificationListQuerySchema.parse({
      unreadOnly: request.nextUrl.searchParams.get("unreadOnly") ?? undefined,
      limit: request.nextUrl.searchParams.get("limit") ?? undefined
    });
    const notifications = await listUserNotifications(context, query);
    return ok(notifications);
  });
}
