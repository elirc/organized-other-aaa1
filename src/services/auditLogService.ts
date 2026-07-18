/*
 * What this file does:
 * Owns tenant-scoped audit log querying for compliance and debugging.
 * What calls it:
 * `src/app/api/audit-logs/route.ts`.
 * What it calls:
 * Audit log repository.
 * Junior gotcha:
 * Audit data is sensitive too; exposing it without a dedicated permission leaks who changed what and when.
 */

import { listAuditLogs } from "@/repositories/auditLogRepository";
import type { AuthContext } from "@/types/auth";

export async function listTenantAuditLogs(
  context: AuthContext,
  input: { entityType?: "LEAD" | "CONTACT" | "DEAL"; entityId?: string; action?: string; limit: number }
) {
  return listAuditLogs(context, input);
}

// ⚠️ SENIOR NOTE: Audit reads are intentionally separate from normal entity reads because the audience and risk are different.
