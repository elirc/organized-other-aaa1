/*
 * What this file does:
 * Exposes tenant audit log reads for privileged users.
 * What calls it:
 * Admin/compliance tooling and support workflows.
 * What it calls:
 * `withAuth`, audit query validation, and `src/services/auditLogService.ts`.
 * Junior gotcha:
 * Audit log access should be permissioned separately from normal entity reads.
 */

import type { NextRequest } from "next/server";
import { ok } from "@/lib/http/responses";
import { withAuth } from "@/lib/middleware/withAuth";
import { parseAuditLogQuery } from "@/lib/validation/auditLogSchemas";
import { listTenantAuditLogs } from "@/services/auditLogService";

export async function GET(request: NextRequest) {
  return withAuth(request, "audit:read", async (context) => {
    const query = parseAuditLogQuery(request.nextUrl.searchParams);
    return ok(await listTenantAuditLogs(context, query));
  });
}
