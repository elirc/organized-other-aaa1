/*
 * What this file does:
 * Persists user notifications and read state.
 * What calls it:
 * `src/services/notificationService.ts`, workflow processing, and reminder workers.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Notifications are user-specific state, so listing must scope by both tenant and recipient user.
 */

import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { NotificationTypeValue } from "@/types/automation";
import type { AuthContext } from "@/types/auth";

type NotificationDb = { notification: any };

export async function createNotification(
  tenantId: string,
  input: {
    userId: string;
    type: NotificationTypeValue;
    title: string;
    body: string;
    linkUrl?: string;
    metadata?: unknown;
  },
  db: NotificationDb = prisma as unknown as NotificationDb
) {
  return db.notification.create({
    data: {
      ...input,
      metadata: input.metadata ?? undefined,
      // Tenant scoping decision: notifications belong to the same tenant context as the triggering workflow.
      tenantId
    }
  });
}

export async function listNotifications(
  context: AuthContext,
  input: { unreadOnly?: boolean; limit?: number },
  db: NotificationDb = prisma as unknown as NotificationDb
) {
  return db.notification.findMany({
    where: {
      ...tenantScope(context),
      userId: context.userId,
      ...(input.unreadOnly ? { readAt: null } : {})
    },
    orderBy: { createdAt: "desc" },
    take: input.limit ?? 50
  });
}

export async function markNotificationRead(
  context: AuthContext,
  notificationId: string,
  db: NotificationDb = prisma as unknown as NotificationDb
) {
  return db.notification.updateMany({
    where: { id: notificationId, ...tenantScope(context), userId: context.userId, readAt: null },
    data: { readAt: new Date() }
  });
}

// ⚠️ SENIOR NOTE: Read-state writes include both tenantId and userId so one user cannot mark another user's
// notification as read by guessing the ID.
