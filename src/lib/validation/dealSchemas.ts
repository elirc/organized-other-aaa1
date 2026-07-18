/*
 * What this file does:
 * Defines Zod schemas for deal creation, list queries, and stage transitions.
 * What calls it:
 * Deal API routes and `src/services/dealService.ts`.
 * What it calls:
 * `src/lib/validation/filterSchemas.ts`.
 * Junior gotcha:
 * Stage changes need validation beyond "stageId is a string"; services must verify pipeline and status rules.
 */

import { EntityType, ForecastCategory } from "@prisma/client";
import { z } from "zod";
import { parseFiltersForEntity } from "@/lib/validation/filterSchemas";

export const createDealSchema = z.object({
  name: z.string().min(1).max(160),
  amount: z.coerce.number().nonnegative().max(500_000_000),
  pipelineId: z.string(),
  stageId: z.string(),
  contactId: z.string().optional(),
  leadId: z.string().optional(),
  ownerId: z.string().optional(),
  forecastCategory: z.nativeEnum(ForecastCategory).optional(),
  expectedCloseDate: z.coerce.date().optional()
});

export const moveDealStageSchema = z.object({
  stageId: z.string(),
  reason: z.string().max(240).optional()
});

export const dealListQuerySchema = z.object({
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sortField: z.enum(["createdAt", "expectedCloseDate", "amount", "name", "status"]).default("createdAt"),
  sortDirection: z.enum(["asc", "desc"]).default("desc"),
  filters: z.unknown().optional()
});

export function parseDealListQuery(searchParams: URLSearchParams) {
  const raw = Object.fromEntries(searchParams.entries());
  const parsed = dealListQuerySchema.parse(raw);

  // ⚠️ SENIOR NOTE: Reports and exports reuse this query shape. Validating it once keeps UI, CSV export,
  // and report screens from drifting into different data access rules.
  return {
    entityType: EntityType.DEAL,
    search: parsed.search,
    page: parsed.page,
    pageSize: parsed.pageSize,
    sort: { field: parsed.sortField, direction: parsed.sortDirection },
    filters: parseFiltersForEntity(EntityType.DEAL, parsed.filters)
  };
}
