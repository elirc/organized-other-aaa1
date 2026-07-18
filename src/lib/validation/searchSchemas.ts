/*
 * What this file does:
 * Validates search query parameters for the search read-model endpoint.
 * What calls it:
 * `src/app/api/search/route.ts` and tests.
 * What it calls:
 * Zod and Prisma entity enums.
 * Junior gotcha:
 * Search endpoints need their own validation limits or they quietly become unbounded list endpoints.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";

export const searchQuerySchema = z.object({
  q: z.string().min(1).max(120),
  entityType: z.nativeEnum(EntityType).optional(),
  limit: z.coerce.number().int().min(1).max(25).default(10)
});

export function parseSearchQuery(searchParams: URLSearchParams) {
  const raw = Object.fromEntries(searchParams.entries());
  return searchQuerySchema.parse(raw);
}

// ⚠️ SENIOR NOTE: Search returns hydrated entities, so strict limits prevent one endpoint from turning into a
// high-cost fan-out across multiple repositories.
