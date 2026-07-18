/*
 * What this file does:
 * Validates export requests before they enqueue background work.
 * What calls it:
 * `src/app/api/exports/deals/route.ts` and `src/services/exportService.ts`.
 * What it calls:
 * `src/lib/validation/filterSchemas.ts`.
 * Junior gotcha:
 * Export endpoints are read endpoints with high blast radius; validation must match the list endpoint.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";
import { filterGroupSchema, validateFiltersForEntity } from "@/lib/validation/filterSchemas";

export const createDealExportSchema = z
  .object({
    filters: filterGroupSchema.optional()
  })
  .superRefine((value, ctx) => {
    if (!value.filters) {
      return;
    }

    try {
      validateFiltersForEntity(EntityType.DEAL, value.filters);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: error instanceof Error ? error.message : "Invalid export filters",
        path: ["filters"]
      });
    }
  });

// ⚠️ SENIOR NOTE: CSV exports often bypass pagination. Keeping their filters allowlisted prevents a customer
// from accidentally running a huge unindexed export query during business hours.
