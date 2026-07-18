/*
 * What this file does:
 * Owns notification listing, read-state changes, and workflow/reminder notification creation.
 * What calls it:
 * Notification API routes, workflow processing, and reminder workers.
 * What it calls:
 * Notification repository and audit repository.
 * Junior gotcha:
 * A notification is not just text; read-state changes are user-owned writes that need server enforcement.
 */

import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as notificationRepository from "@/repositories/notificationRepository";
import { notificationTypes, type NotificationTypeValue } from "@/types/automation";
import type { AuthContext } from "@/types/auth";

export async function listUserNotifications(context: AuthContext, input: { unreadOnly?: boolean; limit?: number }) {
  return notificationRepository.listNotifications(context, input);
}

export async function markUserNotificationRead(context: AuthContext, notificationId: string) {
  await notificationRepository.markNotificationRead(context, notificationId);
  return { id: notificationId, read: true };
}

export async function createWorkflowNotification(
  tenantId: string,
  input: { userId: string; type?: NotificationTypeValue; title: string; body: string; linkUrl?: string; metadata?: unknown }
) {
  return notificationRepository.createNotification(tenantId, {
    userId: input.userId,
    type: input.type ?? notificationTypes.WORKFLOW,
    title: input.title,
    body: input.body,
    linkUrl: input.linkUrl,
    metadata: input.metadata
  });
}

export async function auditNotificationPreferenceChange(
  context: AuthContext,
  action: "notification.read",
  metadata: Record<string, unknown>
) {
  await writeAuditLog(context, { action, metadata: metadata as never });
}

// ⚠️ SENIOR NOTE: Workflow/reminder notifications bypass AuthContext because workers create them from durable
// tenant-owned triggers, not from a live user request.
