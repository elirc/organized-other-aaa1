/*
 * What this file does:
 * Owns tenant feature flag management and read helpers.
 * What calls it:
 * Feature flag API routes and future flag-aware services.
 * What it calls:
 * Feature flag repository and audit repository.
 * Junior gotcha:
 * Flags are part of production control, so changes need audit trails just like domain writes.
 */

import { badRequest } from "@/lib/http/errors";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as featureFlagRepository from "@/repositories/featureFlagRepository";
import type { AuthContext } from "@/types/auth";

export async function listTenantFeatureFlags(context: AuthContext) {
  return featureFlagRepository.listFeatureFlags(context);
}

export async function createTenantFeatureFlag(
  context: AuthContext,
  input: { key: string; enabled?: boolean; config?: unknown }
) {
  const key = normalizeKey(input.key);
  const created = await featureFlagRepository.createFeatureFlag(context, {
    key,
    enabled: input.enabled ?? false,
    config: input.config as never
  });

  await writeAuditLog(context, {
    action: "feature_flag.created",
    metadata: { featureFlagId: created.id, key, enabled: created.enabled }
  });

  return created;
}

export async function updateTenantFeatureFlag(
  context: AuthContext,
  flagId: string,
  input: { enabled?: boolean; config?: unknown }
) {
  await featureFlagRepository.updateFeatureFlag(context, flagId, {
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    ...(input.config !== undefined ? { config: input.config as never } : {})
  });

  await writeAuditLog(context, {
    action: "feature_flag.updated",
    metadata: { featureFlagId: flagId, enabled: input.enabled }
  });

  return { id: flagId, updated: true };
}

export async function isFeatureEnabled(tenantId: string, key: string) {
  const flag = await featureFlagRepository.findFeatureFlagByKey(tenantId, normalizeKey(key));
  return Boolean(flag?.enabled);
}

function normalizeKey(key: string) {
  const normalized = key.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "_");
  if (!normalized) {
    throw badRequest("Feature flag key is required");
  }

  return normalized;
}

// ⚠️ SENIOR NOTE: Flag keys are normalized centrally so rollout checks and admin UIs do not drift on casing.
