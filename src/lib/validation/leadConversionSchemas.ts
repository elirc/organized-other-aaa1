/*
 * What this file does:
 * Validates lead conversion requests before the service creates contact/deal records.
 * What calls it:
 * `src/app/api/leads/[leadId]/convert/route.ts` and `src/services/leadConversionService.ts`.
 * What it calls:
 * Zod.
 * Junior gotcha:
 * Conversion input spans multiple entities, so a generic lead update schema is too weak here.
 */

import { z } from "zod";

export const convertLeadSchema = z.object({
  createDeal: z.boolean().default(false),
  dealName: z.string().min(1).max(160).optional(),
  dealAmount: z.coerce.number().nonnegative().max(500_000_000).optional(),
  pipelineId: z.string().optional(),
  stageId: z.string().optional(),
  expectedCloseDate: z.coerce.date().optional()
}).superRefine((value, ctx) => {
  if (!value.createDeal) {
    return;
  }

  for (const field of ["pipelineId", "stageId", "dealName", "dealAmount"] as const) {
    if (value[field] === undefined || value[field] === "") {
      ctx.addIssue({
        code: "custom",
        path: [field],
        message: `${field} is required when createDeal is true`
      });
    }
  }
});

// ⚠️ SENIOR NOTE: Deal creation is optional, but when requested all deal fields are required so conversion
// cannot create a dangling zero-value opportunity by accident.
