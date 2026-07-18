/*
 * What this file does:
 * Persists tenant-scoped feature flag configuration.
 * What calls it:
 * `src/services/featureFlagService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Feature flags are tenant config, so reads and writes must stay tenant-scoped even for admins.
 */

import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type FeatureFlagDb = { featureFlag: any };

export async function listFeatureFlags(context: AuthContext, db: FeatureFlagDb = prisma as unknown as FeatureFlagDb) {
  return db.featureFlag.findMany({
    where: tenantScope(context),
    orderBy: { key: "asc" }
  });
}

export async function createFeatureFlag(
  context: AuthContext,
  input: { key: string; enabled: boolean; config?: unknown },
  db: FeatureFlagDb = prisma as unknown as FeatureFlagDb
) {
  return db.featureFlag.create({
    data: {
      ...input,
      // Tenant scoping decision: feature flags belong to one tenant and are attributable to one actor.
      tenantId: context.tenantId,
      createdById: context.userId
    }
  });
}

export async function updateFeatureFlag(
  context: AuthContext,
  flagId: string,
  input: { enabled?: boolean; config?: unknown },
  db: FeatureFlagDb = prisma as unknown as FeatureFlagDb
) {
  return db.featureFlag.updateMany({
    where: {
      id: flagId,
      ...tenantScope(context)
    },
    data: input
  });
}

export async function findFeatureFlagByKey(
  tenantId: string,
  key: string,
  db: FeatureFlagDb = prisma as unknown as FeatureFlagDb
) {
  return db.featureFlag.findFirst({
    where: { tenantId, key }
  });
}

// ⚠️ SENIOR NOTE: Flag lookup by key is tenant-scoped because two customers can safely use the same flag names.
