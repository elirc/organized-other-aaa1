/*
 * What this file does:
 * Provides small helpers for tenant and owner visibility filters.
 * What calls it:
 * Tenant-owned repositories such as `leadRepository.ts` and `dealRepository.ts`.
 * What it calls:
 * No runtime dependencies.
 * Junior gotcha:
 * Applying owner visibility without tenant visibility still allows cross-tenant reads by ID.
 */

import { RecordShareAccess } from "@prisma/client";
import type { AuthContext } from "@/types/auth";

export function tenantScope(context: AuthContext) {
  // Tenant scoping decision: every tenant-owned repository spreads this into Prisma where clauses
  // so data access is tenant-first even before feature-specific filters are added.
  return { tenantId: context.tenantId };
}

export function ownerVisibilityScope(context: AuthContext, ownerField = "ownerId") {
  if (context.visibility === "tenant") {
    return {};
  }

  if (context.visibility === "team") {
    const visibleOwnerIds = context.visibleOwnerIds.length > 0 ? context.visibleOwnerIds : [context.userId];

    // Tenant scoping decision: team visibility narrows ownerId to the manager's computed hierarchy.
    return { [ownerField]: { in: visibleOwnerIds } };
  }

  // ⚠️ SENIOR NOTE: Sales reps see only their owned records. This helper is intentionally additive;
  // repositories still need `tenantScope(context)` alongside it.
  return { [ownerField]: context.userId };
}

export function recordAccessScope(
  context: AuthContext,
  access: RecordShareAccess = RecordShareAccess.READ,
  ownerField = "ownerId",
  shareRelationField = "recordShares"
) {
  if (context.visibility === "tenant") {
    return {};
  }

  const shareRecipients: Array<Record<string, unknown>> = [{ sharedWithUserId: context.userId }];
  if (context.visibleTeamIds.length > 0) {
    shareRecipients.push({ sharedWithTeamId: { in: context.visibleTeamIds } });
  }

  const shareWhere = {
    tenantId: context.tenantId,
    revokedAt: null,
    AND: [
      { OR: shareRecipients },
      { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }
    ],
    ...(access === RecordShareAccess.WRITE ? { access: RecordShareAccess.WRITE } : {})
  };

  // Tenant scoping decision: record shares expand owner visibility only inside the same tenant.
  // The repository still combines this with `tenantScope(context)` at the top level.
  return {
    OR: [
      ownerVisibilityScope(context, ownerField),
      {
        [shareRelationField]: {
          some: shareWhere
        }
      }
    ]
  };
}

export function notDeletedScope() {
  return { deletedAt: null };
}
