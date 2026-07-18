/*
 * What this file does:
 * Validates forecast report query parameters.
 * What calls it:
 * `src/app/api/reports/forecast/route.ts`.
 * What it calls:
 * Zod.
 * Junior gotcha:
 * Report windows must be explicit; "current quarter" belongs in UI defaults, not hidden backend behavior.
 */

import { z } from "zod";

export const forecastQuerySchema = z.object({
  periodStart: z.coerce.date(),
  periodEnd: z.coerce.date()
}).refine((value) => value.periodEnd > value.periodStart, {
  path: ["periodEnd"],
  message: "periodEnd must be after periodStart"
});

// ⚠️ SENIOR NOTE: The route requires concrete dates so scheduled reports and UI reports use the same contract.
