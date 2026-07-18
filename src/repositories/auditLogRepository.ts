/*
 * What this file does:
 * Writes and queries tenant-scoped audit events for meaningful CRM actions.
 * What calls it:
 * Services such as `leadService.ts`, `dealService.ts`, `opsService.ts`, and `auditLogService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Audit logs are only useful when the service logs after the business operation succeeds.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type AuditDb = Pick<typeof prisma, "auditLog">;

export async function writeAuditLog(
  context: AuthContext,
  input: Omit<Prisma.AuditLogUncheckedCreateInput, "tenantId" | "actorUserId">,
  db: AuditDb = prisma
) {
  return db.auditLog.create({
    data: {
      ...input,
      // Tenant scoping decision: audit events are partitioned by the active tenant for compliance review.
      tenantId: context.tenantId,
      actorUserId: context.userId
    }
  });
}

export async function listAuditLogs(
  context: AuthContext,
  input: { entityType?: Prisma.AuditLogWhereInput["entityType"]; entityId?: string; action?: string; limit: number },
  db: AuditDb = prisma
) {
  return db.auditLog.findMany({
    where: {
      ...tenantScope(context),
      ...(input.entityType ? { entityType: input.entityType } : {}),
      ...(input.entityId ? { entityId: input.entityId } : {}),
      ...(input.action ? { action: input.action } : {})
    },
    orderBy: { createdAt: "desc" },
    take: input.limit,
    include: {
      actor: {
        select: {
          id: true,
          name: true,
          email: true
        }
      }
    }
  });
}

// ⚠️ SENIOR NOTE: Auditing does not replace authorization. It tells you what happened after guards already
// decided the caller was allowed to do it.
