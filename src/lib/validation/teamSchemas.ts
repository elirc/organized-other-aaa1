/*
 * What this file does:
 * Validates team hierarchy and team membership requests.
 * What calls it:
 * `src/app/api/teams/route.ts` and `src/services/teamService.ts`.
 * What it calls:
 * Zod.
 * Junior gotcha:
 * Parent team and manager IDs must be validated in the service with tenant context, not trusted from input.
 */

import { z } from "zod";

export const createTeamSchema = z.object({
  name: z.string().min(1).max(120),
  parentTeamId: z.string().optional(),
  managerUserId: z.string().optional(),
  memberUserIds: z.array(z.string()).max(100).default([])
});

// ⚠️ SENIOR NOTE: `memberUserIds` is capped so one request cannot create a huge nested write by accident.
