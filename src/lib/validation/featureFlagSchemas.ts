/*
 * What this file does:
 * Defines Zod schemas for feature flag management endpoints.
 * What calls it:
 * Feature flag API routes and tests.
 * What it calls:
 * Zod only.
 * Junior gotcha:
 * Config blobs still need a typed boundary, even if that boundary is permissive JSON.
 */

import { z } from "zod";

export const createFeatureFlagSchema = z.object({
  key: z.string().min(1).max(80),
  enabled: z.boolean().optional(),
  config: z.unknown().optional()
});

export const updateFeatureFlagSchema = z.object({
  enabled: z.boolean().optional(),
  config: z.unknown().optional()
});

// ⚠️ SENIOR NOTE: We keep config as unknown JSON because different flags evolve at different speeds.
