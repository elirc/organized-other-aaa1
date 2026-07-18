/*
 * What this file does:
 * Defines Zod schemas for contact creation and list queries.
 * What calls it:
 * `src/app/api/contacts/route.ts` and `src/services/contactService.ts`.
 * What it calls:
 * `src/lib/validation/filterSchemas.ts`.
 * Junior gotcha:
 * Contacts can be created from leads, but the service must verify that lead belongs to the same tenant.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";
import { parseFiltersForEntity } from "@/lib/validation/filterSchemas";

export const createContactSchema = z.object({
  leadId: z.string().optional(),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional(),
  companyName: z.string().max(160).optional(),
  title: z.string().max(120).optional(),
  ownerId: z.string().optional()
});

export const contactListQuerySchema = z.object({
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sortField: z.enum(["createdAt", "lastName", "companyName"]).default("createdAt"),
  sortDirection: z.enum(["asc", "desc"]).default("desc"),
  filters: z.unknown().optional()
});

export function parseContactListQuery(searchParams: URLSearchParams) {
  const raw = Object.fromEntries(searchParams.entries());
  const parsed = contactListQuerySchema.parse(raw);

  // ⚠️ SENIOR NOTE: Contacts share the same dynamic filter language as leads and deals, but each entity
  // gets a separate allowlist so a saved view cannot query fields from another table.
  return {
    entityType: EntityType.CONTACT,
    search: parsed.search,
    page: parsed.page,
    pageSize: parsed.pageSize,
    sort: { field: parsed.sortField, direction: parsed.sortDirection },
    filters: parseFiltersForEntity(EntityType.CONTACT, parsed.filters)
  };
}
