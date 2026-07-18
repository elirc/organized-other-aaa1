/*
 * What this file does:
 * Owns tenant-scoped team hierarchy and membership persistence.
 * What calls it:
 * `src/services/teamService.ts` and auth session visibility resolution.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Team hierarchy is authorization data; parent and membership writes must be tenant-scoped.
 */

import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type TeamDb = Pick<typeof prisma, "team" | "teamMembership">;

export async function listTeams(context: AuthContext, db: TeamDb = prisma) {
  return db.team.findMany({
    where: {
      // Tenant scoping decision: teams are org-local authorization configuration.
      ...tenantScope(context),
      deletedAt: null
    },
    orderBy: { name: "asc" },
    include: {
      memberships: true,
      children: { select: { id: true, name: true } }
    }
  });
}

export async function findTeamInTenant(context: AuthContext, teamId: string, db: TeamDb = prisma) {
  return db.team.findFirst({
    where: {
      id: teamId,
      // Tenant scoping decision: parent team validation must not cross tenants.
      ...tenantScope(context),
      deletedAt: null
    }
  });
}

export async function createTeam(
  context: AuthContext,
  input: { name: string; parentTeamId?: string; managerUserId?: string; memberUserIds: string[] },
  db: TeamDb = prisma
) {
  const team = await db.team.create({
    data: {
      // Tenant scoping decision: team tenant comes from AuthContext, never request input.
      tenantId: context.tenantId,
      name: input.name,
      parentTeamId: input.parentTeamId,
      managerUserId: input.managerUserId
    }
  });

  if (input.memberUserIds.length > 0) {
    await db.teamMembership.createMany({
      data: input.memberUserIds.map((userId) => ({
        tenantId: context.tenantId,
        teamId: team.id,
        userId
      })),
      skipDuplicates: true
    });
  }

  // ⚠️ SENIOR NOTE: This function intentionally writes membership rows with the same tenantId as the team.
  return team;
}
