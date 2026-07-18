/*
 * What this file does:
 * Validates duplicate-search and merge requests.
 * What calls it:
 * Duplicate and record-merge API routes plus `src/services/duplicateService.ts`.
 * What it calls:
 * Zod and Prisma enums.
 * Junior gotcha:
 * Merge requests need both source and target IDs; accepting a generic object makes destructive merges too easy.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";

export const duplicateSearchQuerySchema = z
  .object({
    entityType: z.nativeEnum(EntityType),
    email: z.string().email().optional(),
    phone: z.string().min(3).max(40).optional(),
    companyName: z.string().min(2).max(160).optional(),
    name: z.string().min(2).max(160).optional()
  })
  .refine((input) => input.email || input.phone || input.companyName || input.name, {
    message: "At least one duplicate search field is required"
  });

export const mergeRecordsSchema = z.object({
  entityType: z.enum([EntityType.CONTACT]),
  sourceEntityId: z.string().min(1),
  targetEntityId: z.string().min(1),
  fieldStrategy: z
    .object({
      preferSourceFields: z.array(z.enum(["email", "phone", "companyName", "title"])).default([])
    })
    .default({ preferSourceFields: [] })
});

// ⚠️ SENIOR NOTE: This first merge implementation supports CONTACT only because contact merges already touch
// deals, activities, notes, custom fields, shares, audit, and outbox events.
