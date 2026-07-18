/*
 * What this file does:
 * Owns team hierarchy creation and tenant membership validation.
 * What calls it:
 * `src/app/api/teams/route.ts`.
 * What it calls:
 * Team and membership repositories.
 * Junior gotcha:
 * Team membership should reference tenant members, not arbitrary global users.
 */

import { badRequest } from "@/lib/http/errors";
import { createTeamSchema } from "@/lib/validation/teamSchemas";
import { findMembershipForUser } from "@/repositories/membershipRepository";
import * as teamRepository from "@/repositories/teamRepository";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export async function listTeams(context: AuthContext) {
  return teamRepository.listTeams(context);
}

export async function createTeam(context: AuthContext, input: CreateTeamInput) {
  if (input.parentTeamId && !(await teamRepository.findTeamInTenant(context, input.parentTeamId))) {
    throw badRequest("Parent team must belong to the active tenant");
  }

  const userIds = new Set([...input.memberUserIds, ...(input.managerUserId ? [input.managerUserId] : [])]);
  for (const userId of userIds) {
    if (!(await findMembershipForUser(context, userId))) {
      throw badRequest("Team members and manager must belong to the active tenant");
    }
  }

  const team = await teamRepository.createTeam(context, {
    ...input,
    memberUserIds: [...userIds]
  });

  // ⚠️ SENIOR NOTE: Manager is also inserted as a team member so hierarchy visibility includes their own team.
  return team;
}
