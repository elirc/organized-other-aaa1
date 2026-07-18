/*
 * What this file does:
 * Owns export job creation and asynchronous queue dispatch.
 * What calls it:
 * `src/app/api/exports/deals/route.ts`.
 * What it calls:
 * Export repository, in-process export queue, and audit logging.
 * Junior gotcha:
 * Export authorization must happen before queueing because the worker may run outside the original request.
 */

import { EntityType, ExportStatus, Prisma } from "@prisma/client";
import { createDealExportSchema } from "@/lib/validation/exportSchemas";
import { enqueueDealExportJob } from "@/lib/jobs/exportQueue";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { createExportJob } from "@/repositories/exportRepository";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateDealExportInput = z.infer<typeof createDealExportSchema>;

export async function createDealExport(context: AuthContext, input: CreateDealExportInput) {
  const job = await createExportJob(context, {
    entityType: EntityType.DEAL,
    status: ExportStatus.QUEUED,
    filters: input.filters as Prisma.InputJsonValue | undefined
  });

  await writeAuditLog(context, {
    action: "export.deals_queued",
    entityType: EntityType.DEAL,
    metadata: { exportJobId: job.id }
  });

  enqueueDealExportJob(context, job.id, input.filters);

  // ⚠️ SENIOR NOTE: The worker receives a snapshot of AuthContext. In a production queue, serialize only the
  // minimum trusted claims and re-check permissions if exports can run much later.
  return job;
}
