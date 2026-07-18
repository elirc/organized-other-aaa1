/*
 * What this file does:
 * Exposes team hierarchy list/create endpoints.
 * What calls it:
 * Future admin/team settings UI and REST clients.
 * What it calls:
 * `withAuth`, team schemas, and `src/services/teamService.ts`.
 * Junior gotcha:
 * Team hierarchy controls visibility, so it is authorization data, not cosmetic metadata.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createTeamSchema } from "@/lib/validation/teamSchemas";
import * as teamService from "@/services/teamService";

export async function GET(request: NextRequest) {
  return withAuth(request, "team:manage", async (context) => {
    const teams = await teamService.listTeams(context);
    return ok(teams);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "team:manage", async (context) => {
    const input = createTeamSchema.parse(await readJson(request));
    const team = await teamService.createTeam(context, input);

    // ⚠️ SENIOR NOTE: The service validates every manager/member belongs to the active tenant.
    return created(team);
  });
}
