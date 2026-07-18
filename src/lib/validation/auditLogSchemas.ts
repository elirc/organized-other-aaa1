/*
 * What this file does:
 * Defines query validation for audit log reads.
 * What calls it:
 * `src/app/api/audit-logs/route.ts`.
 * What it calls:
 * Zod and Prisma entity enums.
 * Junior gotcha:
 * Audit endpoints can get expensive fast without explicit limits.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";

export const auditLogQuerySchema = z.object({
  entityType: z.nativeEnum(EntityType).optional(),
  entityId: z.string().optional(),
  action: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

export function parseAuditLogQuery(searchParams: URLSearchParams) {
  const raw = Object.fromEntries(searchParams.entries());
  return auditLogQuerySchema.parse(raw);
}

// ⚠️ SENIOR NOTE: Audit log reads are bounded because these tables only get larger with time.
