/*
 * What this file does:
 * Exposes feature flag updates for tenant admins.
 * What calls it:
 * Admin configuration tooling.
 * What it calls:
 * `withAuth`, flag validation, and `src/services/featureFlagService.ts`.
 * Junior gotcha:
 * Partial config updates still need server validation; JSON blobs are not a free pass.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { updateFeatureFlagSchema } from "@/lib/validation/featureFlagSchemas";
import { updateTenantFeatureFlag } from "@/services/featureFlagService";

type Params = { params: Promise<{ flagId: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  return withAuth(request, "featureFlag:manage", async (context) => {
    const { flagId } = await params;
    const input = updateFeatureFlagSchema.parse(await readJson(request));
    return ok(await updateTenantFeatureFlag(context, flagId, input));
  });
}
