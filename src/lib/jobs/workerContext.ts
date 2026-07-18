/*
 * What this file does:
 * Reconstructs AuthContext for background workers from persisted tenant/user job ownership.
 * What calls it:
 * Import/export worker processors.
 * What it calls:
 * Prisma Client, `visibilityForRole()`, and `resolveVisibilityScope()`.
 * Junior gotcha:
 * Workers cannot trust stale serialized roles; they should rebuild authorization context from the database.
 */

import { prisma } from "@/lib/db/prisma";
import { visibilityForRole } from "@/lib/auth/permissions";
import { resolveVisibilityScope } from "@/lib/auth/session";
import type { AuthContext } from "@/types/auth";

export async function buildWorkerAuthContext(tenantId: string, userId: string): Promise<AuthContext> {
  const membership = await prisma.tenantMembership.findFirst({
    where: { tenantId, userId },
    include: { user: { select: { platformRole: true } } }
  });

  if (!membership) {
    throw new Error("Worker could not resolve tenant membership for job requester");
  }

  const visibility = visibilityForRole(membership.role);
  const visibilityScope = await resolveVisibilityScope(tenantId, userId, visibility);

  // ⚠️ SENIOR NOTE: Worker context is rebuilt at processing time so role changes affect queued jobs.
  return {
    userId,
    tenantId,
    orgRole: membership.role,
    platformRole: membership.user.platformRole,
    visibility,
    visibleOwnerIds: visibilityScope.visibleOwnerIds,
    visibleTeamIds: visibilityScope.visibleTeamIds
  };
}
