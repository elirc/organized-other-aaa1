/*
 * What this file does:
 * Persists record-level shares for leads, contacts, and deals.
 * What calls it:
 * `src/services/recordShareService.ts` and repository visibility scopes.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * A share is tenant authorization data, so create and list operations must always include tenantId.
 */

import { EntityType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type RecordShareDb = Pick<typeof prisma, "recordShare">;

export function entityShareField(entityType: EntityType) {
  if (entityType === EntityType.LEAD) {
    return "leadId" as const;
  }

  if (entityType === EntityType.CONTACT) {
    return "contactId" as const;
  }

  return "dealId" as const;
}

export async function createRecordShare(
  context: AuthContext,
  input: Omit<Prisma.RecordShareUncheckedCreateInput, "tenantId" | "createdById">,
  db: RecordShareDb = prisma
) {
  return db.recordShare.create({
    data: {
      ...input,
      // Tenant scoping decision: the actor's session owns tenant and creator identity.
      tenantId: context.tenantId,
      createdById: context.userId
    }
  });
}

export async function listRecordShares(
  context: AuthContext,
  input: { entityType: EntityType; entityId: string },
  db: RecordShareDb = prisma
) {
  return db.recordShare.findMany({
    where: {
      ...tenantScope(context),
      entityType: input.entityType,
      [entityShareField(input.entityType)]: input.entityId,
      revokedAt: null
    },
    orderBy: { createdAt: "desc" },
    include: {
      sharedWithUser: { select: { id: true, name: true, email: true } },
      sharedWithTeam: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true, email: true } }
    }
  });
}

export async function findRecordShareById(context: AuthContext, shareId: string, db: RecordShareDb = prisma) {
  return db.recordShare.findFirst({
    where: { id: shareId, ...tenantScope(context) }
  });
}

export async function revokeRecordShare(context: AuthContext, shareId: string, db: RecordShareDb = prisma) {
  return db.recordShare.updateMany({
    where: { id: shareId, ...tenantScope(context), revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

// ⚠️ SENIOR NOTE: The polymorphic record field is chosen from `EntityType`, never from client-provided JSON keys.
