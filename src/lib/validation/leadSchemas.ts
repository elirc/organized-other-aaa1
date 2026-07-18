/*
 * What this file does:
 * Defines Zod schemas for lead API input and list query parsing.
 * What calls it:
 * `src/app/api/leads/route.ts`, `src/services/leadService.ts`, and tests.
 * What it calls:
 * `src/lib/validation/filterSchemas.ts` for dynamic filter validation.
 * Junior gotcha:
 * Validating only required fields misses dangerous optional fields such as caller-provided ownerId.
 */

import { EntityType, LeadStatus } from "@prisma/client";
import { z } from "zod";
import { parseFiltersForEntity } from "@/lib/validation/filterSchemas";

export const createLeadSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  companyName: z.string().max(160).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional(),
  source: z.string().max(80).optional(),
  status: z.nativeEnum(LeadStatus).optional(),
  estimatedValue: z.coerce.number().nonnegative().max(100_000_000).optional(),
  ownerId: z.string().optional()
});

export const updateLeadSchema = createLeadSchema.partial().extend({
  status: z.nativeEnum(LeadStatus).optional()
});

export const leadListQuerySchema = z.object({
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sortField: z.enum(["createdAt", "lastName", "companyName", "estimatedValue", "status"]).default("createdAt"),
  sortDirection: z.enum(["asc", "desc"]).default("desc"),
  filters: z.unknown().optional()
});

export function parseLeadListQuery(searchParams: URLSearchParams) {
  const raw = Object.fromEntries(searchParams.entries());
  const parsed = leadListQuerySchema.parse(raw);

  // ⚠️ SENIOR NOTE: Filter JSON is parsed after basic query parsing so malformed list URLs fail before
  // repository code can build an expensive query.
  return {
    entityType: EntityType.LEAD,
    search: parsed.search,
    page: parsed.page,
    pageSize: parsed.pageSize,
    sort: { field: parsed.sortField, direction: parsed.sortDirection },
    filters: parseFiltersForEntity(EntityType.LEAD, parsed.filters)
  };
}
