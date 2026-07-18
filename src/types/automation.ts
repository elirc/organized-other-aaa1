/*
 * What this file does:
 * Provides stable local enum-like values for workflow and notification automation code.
 * What calls it:
 * Workflow schemas/services, notification services, and reminder workers.
 * What it calls:
 * No runtime dependencies.
 * Junior gotcha:
 * Generated database enums are great, but a local domain constant can be simpler when type generation gets noisy.
 */

export const notificationTypes = {
  WORKFLOW: "WORKFLOW",
  ACTIVITY_REMINDER: "ACTIVITY_REMINDER",
  APPROVAL_REMINDER: "APPROVAL_REMINDER",
  SYSTEM: "SYSTEM"
} as const;

export type NotificationTypeValue = (typeof notificationTypes)[keyof typeof notificationTypes];

export const workflowActionTypes = {
  CREATE_NOTIFICATION: "CREATE_NOTIFICATION",
  CREATE_ACTIVITY: "CREATE_ACTIVITY"
} as const;

export type WorkflowActionTypeValue = (typeof workflowActionTypes)[keyof typeof workflowActionTypes];

// ⚠️ SENIOR NOTE: These values mirror database enums, but live locally so service code can stay explicit even
// when generated Prisma types are awkward to thread through test doubles and boundary layers.
