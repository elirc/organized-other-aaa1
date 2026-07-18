/*
 * What this file does:
 * Owns tenant-scoped database access for CRM activities.
 * What calls it:
 * `src/services/activityService.ts`, workflow processing, and reminder workers.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Activity records use polymorphic entity IDs, so the service must verify the parent before creation.
 */

import { ActivityStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type ActivityDb = Pick<typeof prisma, "activity">;

export async function createActivity(
  context: AuthContext,
  input: Omit<Prisma.ActivityUncheckedCreateInput, "tenantId">,
  db: ActivityDb = prisma
) {
  return db.activity.create({
    data: {
      ...input,
      // Tenant scoping decision: activity tenantId is injected after parent verification in the service.
      tenantId: context.tenantId,
      assignedToId: input.assignedToId ?? context.userId
    }
  });
}

export async function listActivitiesForEntity(
  context: AuthContext,
  input: Pick<Prisma.ActivityWhereInput, "entityType" | "entityId">,
  db: ActivityDb = prisma
) {
  return db.activity.findMany({
    where: {
      ...input,
      // Tenant scoping decision: polymorphic parent IDs are only safe when paired with tenantId.
      ...tenantScope(context)
    },
    orderBy: [{ status: "asc" }, { dueAt: "asc" }]
  });
}

export async function createActivityForWorkflow(
  tenantId: string,
  input: Omit<Prisma.ActivityUncheckedCreateInput, "tenantId">,
  db: ActivityDb = prisma
) {
  return db.activity.create({
    data: {
      ...input,
      // Tenant scoping decision: workflow-created activities still belong to the tenant that emitted the event.
      tenantId
    }
  });
}

export async function listDueActivitiesNeedingReminder(limit = 25, db: ActivityDb = prisma) {
  return db.activity.findMany({
    where: {
      status: ActivityStatus.OPEN,
      dueAt: { lte: new Date() },
      reminderSentAt: null
    } as never,
    orderBy: { dueAt: "asc" },
    take: limit
  });
}

export async function markActivityReminderSent(tenantId: string, activityId: string, db: ActivityDb = prisma) {
  return db.activity.updateMany({
    where: { id: activityId, tenantId, reminderSentAt: null } as never,
    data: { reminderSentAt: new Date() } as never
  });
}

// ⚠️ SENIOR NOTE: This repository does not know whether `entityId` points to a lead, contact, or deal.
// That check stays in the service so it can branch by entityType explicitly.
