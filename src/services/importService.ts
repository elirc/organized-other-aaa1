/*
 * What this file does:
 * Owns CSV import job creation and queue dispatch.
 * What calls it:
 * `src/app/api/imports/leads/route.ts`.
 * What it calls:
 * CSV parser, import repository, import queue, and audit repository.
 * Junior gotcha:
 * The request should create a job and return; the row work belongs in a worker boundary.
 */

import { EntityType } from "@prisma/client";
import { badRequest } from "@/lib/http/errors";
import { parseCsv } from "@/lib/import/csv";
import { enqueueImportJob } from "@/lib/jobs/importQueue";
import { createLeadImportSchema } from "@/lib/validation/importSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { createImportJobWithRows, findImportJob } from "@/repositories/importRepository";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateLeadImportInput = z.infer<typeof createLeadImportSchema>;

export async function createLeadImport(context: AuthContext, input: CreateLeadImportInput) {
  const parsed = parseCsv(input.csvText);
  const missingHeaders = Object.values(input.columnMapping).filter((header) => header && !parsed.headers.includes(header));

  if (missingHeaders.length > 0) {
    throw badRequest(`CSV is missing mapped headers: ${missingHeaders.join(", ")}`);
  }

  const job = await createImportJobWithRows(context, {
    entityType: EntityType.LEAD,
    sourceFileName: input.sourceFileName,
    columnMapping: input.columnMapping,
    rows: parsed.rows
  });

  await writeAuditLog(context, {
    action: "import.leads_queued",
    entityType: EntityType.LEAD,
    metadata: { importJobId: job.id, totalRows: parsed.rows.length }
  });

  enqueueImportJob(context, job.id);

  // ⚠️ SENIOR NOTE: Returning the queued job gives clients a stable polling target instead of waiting for rows.
  return job;
}

export async function getImportJob(context: AuthContext, jobId: string) {
  return findImportJob(context, jobId);
}
