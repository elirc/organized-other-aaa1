/*
 * What this file does:
 * Defines Zod schemas for retention hold management and purge execution.
 * What calls it:
 * Retention API routes and tests.
 * What it calls:
 * Zod and Prisma enums.
 * Junior gotcha:
 * Retention actions are destructive-adjacent, so the input contract should be explicit and boring.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";

export const createRetentionHoldSchema = z.object({
  entityType: z.nativeEnum(EntityType),
  entityId: z.string().min(1),
  reason: z.string().min(3).max(240),
  expiresAt: z.coerce.date().optional()
});

export const runRetentionSchema = z.object({
  olderThanDays: z.coerce.number().int().min(1).max(3650).default(30),
  limitPerEntity: z.coerce.number().int().min(1).max(500).default(100),
  dryRun: z.boolean().optional().default(true)
});

// ⚠️ SENIOR NOTE: Dry-run defaults to true so operators have to opt in to destructive behavior.
