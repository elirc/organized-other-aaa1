/*
 * What this file does:
 * Exposes tenant feature flag listing and creation.
 * What calls it:
 * Admin platform/configuration tooling.
 * What it calls:
 * `withAuth`, flag validation, and `src/services/featureFlagService.ts`.
 * Junior gotcha:
 * Feature flag management is a privileged config surface, not a normal user endpoint.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createFeatureFlagSchema } from "@/lib/validation/featureFlagSchemas";
import { createTenantFeatureFlag, listTenantFeatureFlags } from "@/services/featureFlagService";

export async function GET(request: NextRequest) {
  return withAuth(request, "featureFlag:manage", async (context) => ok(await listTenantFeatureFlags(context)));
}

export async function POST(request: NextRequest) {
  return withAuth(request, "featureFlag:manage", async (context) => {
    const input = createFeatureFlagSchema.parse(await readJson(request));
    return created(await createTenantFeatureFlag(context, input));
  });
}
