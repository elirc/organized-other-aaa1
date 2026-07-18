/*
 * What this file does:
 * Validates CSV import requests and column mappings.
 * What calls it:
 * `src/app/api/imports/leads/route.ts` and `src/services/importService.ts`.
 * What it calls:
 * Zod.
 * Junior gotcha:
 * Imports must validate mapping before queueing work, otherwise every row fails later with vague errors.
 */

import { z } from "zod";

export const leadImportColumnMappingSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().optional(),
  companyName: z.string().optional(),
  phone: z.string().optional(),
  source: z.string().optional(),
  estimatedValue: z.string().optional()
});

export const createLeadImportSchema = z.object({
  sourceFileName: z.string().min(1).max(180),
  csvText: z.string().min(1).max(2_000_000),
  columnMapping: leadImportColumnMappingSchema
});

// ⚠️ SENIOR NOTE: This endpoint accepts raw CSV text for the learning app. Production code should store the
// uploaded file first and queue a job that reads from durable object storage.
