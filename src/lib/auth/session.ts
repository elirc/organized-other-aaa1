/*
 * What this file does:
 * Reads a request session token and resolves it into an AuthContext.
 * What calls it:
 * `src/lib/middleware/withAuth.ts`.
 * What it calls:
 * `src/lib/db/prisma.ts`, `src/lib/auth/permissions.ts`, and Node crypto.
 * Junior gotcha:
 * Trusting a tenant ID header without checking the user's membership leaks cross-tenant data.
 */

import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { unauthorized } from "@/lib/http/errors";
import { visibilityForRole } from "@/lib/auth/permissions";
import { findApiTokenByHash, touchApiTokenLastUsed } from "@/repositories/apiTokenRepository";
import type { AuthContext } from "@/types/auth";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getSessionContext(request: NextRequest): Promise<AuthContext> {
  const apiKey = request.headers.get("x-api-key");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const requestedTenantId = request.headers.get("x-tenant-id");

  if (!requestedTenantId || (!token && !apiKey)) {
    throw unauthorized("Missing authentication credential or x-tenant-id header");
  }

  if (apiKey) {
    return resolveApiTokenContext(apiKey, requestedTenantId);
  }

  if (!token) {
    throw unauthorized("Missing bearer token");
  }

  const tokenHash = hashToken(token);

  const session = await prisma.authSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          memberships: {
            // Tenant scoping decision: only load the membership for the tenant requested by this API call.
            where: { tenantId: requestedTenantId }
          }
        }
      }
    }
  });

  if (!session || session.expiresAt <= new Date()) {
    throw unauthorized("Session is expired or invalid");
  }

  if (session.tenantId !== requestedTenantId) {
    throw unauthorized("Session does not belong to requested tenant");
  }

  const membership = session.user.memberships[0];
  if (!membership) {
    throw unauthorized("User is not a member of the requested tenant");
  }

  const visibility = visibilityForRole(membership.role);
  const visibilityScope = await resolveVisibilityScope(session.tenantId, session.userId, visibility);

  // ⚠️ SENIOR NOTE: The context is derived from persisted session and membership state, not caller-provided role
  // headers. This prevents a trivial privilege escalation.
  return {
    userId: session.userId,
    tenantId: session.tenantId,
    orgRole: membership.role,
    platformRole: session.user.platformRole,
    authMode: "session",
    visibility,
    visibleOwnerIds: visibilityScope.visibleOwnerIds,
    visibleTeamIds: visibilityScope.visibleTeamIds
  };
}

async function resolveApiTokenContext(apiKey: string, requestedTenantId: string): Promise<AuthContext> {
  const token = await findApiTokenByHash(requestedTenantId, hashToken(apiKey));

  if (!token || (token.expiresAt && token.expiresAt <= new Date())) {
    throw unauthorized("API token is expired or invalid");
  }

  const visibility = visibilityForRole(token.issuedRole);
  const visibilityScope = await resolveVisibilityScope(token.tenantId, token.createdById, visibility);
  await touchApiTokenLastUsed(token.tenantId, token.id);

  // ⚠️ SENIOR NOTE: Machine auth still derives tenant, role, and visibility from persisted token metadata.
  // Clients only present the secret; they do not choose their role or scope at request time.
  return {
    userId: token.createdById,
    tenantId: token.tenantId,
    orgRole: token.issuedRole,
    platformRole: "USER",
    authMode: "api_token",
    apiTokenId: token.id,
    tokenPermissions: token.scopes,
    visibility,
    visibleOwnerIds: visibilityScope.visibleOwnerIds,
    visibleTeamIds: visibilityScope.visibleTeamIds
  };
}

export async function resolveVisibilityScope(
  tenantId: string,
  userId: string,
  visibility: AuthContext["visibility"]
): Promise<Pick<AuthContext, "visibleOwnerIds" | "visibleTeamIds">> {
  if (visibility === "tenant") {
    return { visibleOwnerIds: [], visibleTeamIds: [] };
  }

  if (visibility === "owned") {
    return { visibleOwnerIds: [userId], visibleTeamIds: [] };
  }

  const teams = await prisma.team.findMany({
    where: {
      // Tenant scoping decision: team hierarchy is tenant configuration, so manager visibility is computed
      // only from teams inside the active tenant.
      tenantId,
      deletedAt: null
    },
    include: {
      memberships: { select: { userId: true } }
    }
  });

  const childTeamsByParent = new Map<string, string[]>();
  for (const team of teams) {
    if (!team.parentTeamId) {
      continue;
    }
    childTeamsByParent.set(team.parentTeamId, [...(childTeamsByParent.get(team.parentTeamId) ?? []), team.id]);
  }

  const managedTeamIds = teams.filter((team) => team.managerUserId === userId).map((team) => team.id);
  const visibleTeamIds = new Set<string>();
  const stack = [...managedTeamIds];

  while (stack.length > 0) {
    const teamId = stack.pop();
    if (!teamId || visibleTeamIds.has(teamId)) {
      continue;
    }

    visibleTeamIds.add(teamId);
    stack.push(...(childTeamsByParent.get(teamId) ?? []));
  }

  const visibleUsers = new Set<string>([userId]);
  for (const team of teams) {
    if (!visibleTeamIds.has(team.id)) {
      continue;
    }

    for (const membership of team.memberships) {
      visibleUsers.add(membership.userId);
    }
  }

  // ⚠️ SENIOR NOTE: Owner IDs scope record rows, while team IDs scope planning rows such as quotas.
  // Collapsing both into one list would make aggregate authorization too broad.
  return { visibleOwnerIds: [...visibleUsers], visibleTeamIds: [...visibleTeamIds] };
}
