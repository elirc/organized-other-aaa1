/*
 * What this file does:
 * Validates saved filter/view definitions.
 * What calls it:
 * `src/app/api/saved-views/route.ts` and `src/services/savedViewService.ts`.
 * What it calls:
 * `src/lib/validation/filterSchemas.ts`.
 * Junior gotcha:
 * Saved filters need the same validation as one-off list filters because they become future database queries.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";
import { filterGroupSchema, validateFiltersForEntity } from "@/lib/validation/filterSchemas";

export const createSavedViewSchema = z
  .object({
    entityType: z.nativeEnum(EntityType),
    name: z.string().min(1).max(120),
    filters: filterGroupSchema,
    columns: z.array(z.string().min(1).max(64)).min(1).max(20),
    isShared: z.boolean().default(false)
  })
  .superRefine((value, ctx) => {
    try {
      validateFiltersForEntity(value.entityType, value.filters);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: error instanceof Error ? error.message : "Invalid saved view filters",
        path: ["filters"]
      });
    }
  });

// ⚠️ SENIOR NOTE: The superRefine repeats dynamic filter validation for persisted views. Otherwise, a bad
// view can sit in the database and fail every time someone opens the CRM list page.
