/*
 * What this file does:
 * Owns activity creation and parent-record access checks.
 * What calls it:
 * `src/app/api/activities/route.ts`.
 * What it calls:
 * Activity repository, entity access service, ownership service, and audit repository.
 * Junior gotcha:
 * The activity delegate cannot validate a polymorphic parent; the service must do it first.
 */

import { EntityType } from "@prisma/client";
import { createActivitySchema } from "@/lib/validation/activitySchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { createActivity as createActivityRecord } from "@/repositories/activityRepository";
import { assertEntityAccess } from "@/services/entityAccessService";
import { resolveAssignableOwner } from "@/services/ownershipService";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateActivityInput = z.infer<typeof createActivitySchema>;

export async function createActivity(context: AuthContext, input: CreateActivityInput) {
  await assertEntityAccess(context, input.entityType, input.entityId);
  const assignedToId = await resolveAssignableOwner(context, input.assignedToId);

  const activity = await createActivityRecord(context, {
    entityType: input.entityType,
    entityId: input.entityId,
    assignedToId,
    type: input.type,
    status: input.status,
    subject: input.subject,
    body: input.body,
    dueAt: input.dueAt
  });

  await writeAuditLog(context, {
    action: "activity.created",
    entityType: input.entityType,
    entityId: input.entityId,
    metadata: { activityId: activity.id, assignedToId }
  });

  // ⚠️ SENIOR NOTE: Activity assignment reuses owner assignment rules because both control visibility and
  // personal workload. Duplicating the check would drift over time.
  return activity;
}
