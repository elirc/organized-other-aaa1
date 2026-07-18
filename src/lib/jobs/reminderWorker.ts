/*
 * What this file does:
 * Processes overdue activity and approval reminders into durable notifications.
 * What calls it:
 * `src/worker.ts` and reminder-focused tests.
 * What it calls:
 * Activity/approval repositories and notification service.
 * Junior gotcha:
 * Reminders need durable state markers so retries do not spam users forever.
 */

import { listApprovalRequestsNeedingReminder, markApprovalReminderSent } from "@/repositories/approvalRepository";
import { listDueActivitiesNeedingReminder, markActivityReminderSent } from "@/repositories/activityRepository";
import { createWorkflowNotification } from "@/services/notificationService";
import { notificationTypes } from "@/types/automation";

export async function processPendingReminders(limit = 25) {
  const [activities, approvals] = await Promise.all([
    listDueActivitiesNeedingReminder(limit),
    listApprovalRequestsNeedingReminder(limit)
  ]);

  let activityNotifications = 0;
  let approvalNotifications = 0;

  for (const activity of activities) {
    await createWorkflowNotification(activity.tenantId, {
      userId: activity.assignedToId,
      type: notificationTypes.ACTIVITY_REMINDER,
      title: `Activity overdue: ${activity.subject}`,
      body: `The ${activity.type.toLowerCase()} activity is due and still open.`,
      linkUrl: `/${activity.entityType.toLowerCase()}s/${activity.entityId}`,
      metadata: {
        activityId: activity.id,
        entityType: activity.entityType,
        entityId: activity.entityId
      }
    });

    await markActivityReminderSent(activity.tenantId, activity.id);
    activityNotifications += 1;
  }

  for (const approval of approvals) {
    if (!approval.reviewerId) {
      continue;
    }

    await createWorkflowNotification(approval.tenantId, {
      userId: approval.reviewerId,
      type: notificationTypes.APPROVAL_REMINDER,
      title: "Approval request needs a decision",
      body: `Deal approval ${approval.id} is still pending review.`,
      linkUrl: `/deals/${approval.dealId}`,
      metadata: {
        approvalRequestId: approval.id,
        dealId: approval.dealId
      }
    });

    await markApprovalReminderSent(approval.tenantId, approval.id);
    approvalNotifications += 1;
  }

  // ⚠️ SENIOR NOTE: Notifications are created before reminder markers are updated so a crash retries the reminder
  // instead of silently skipping it. The tradeoff is possible duplicate notifications without stronger idempotency.
  return {
    activityNotifications,
    approvalNotifications
  };
}
