/*
 * What this file does:
 * Persists import jobs, row-level import outcomes, and worker claim transitions.
 * What calls it:
 * `src/services/importService.ts` and `src/lib/jobs/importQueue.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Bulk imports need row-level status so a few bad rows do not hide which records succeeded.
 */

import { ImportRowStatus, ImportStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type ImportDb = Pick<typeof prisma, "importJob" | "importJobRow">;

export async function createImportJobWithRows(
  context: AuthContext,
  input: {
    entityType: Prisma.ImportJobUncheckedCreateInput["entityType"];
    sourceFileName: string;
    columnMapping: Prisma.InputJsonValue;
    rows: Prisma.InputJsonValue[];
  },
  db: ImportDb = prisma
) {
  return db.importJob.create({
    data: {
      // Tenant scoping decision: import job ownership is derived from the active session.
      tenantId: context.tenantId,
      requestedById: context.userId,
      entityType: input.entityType,
      sourceFileName: input.sourceFileName,
      columnMapping: input.columnMapping,
      totalRows: input.rows.length,
      rows: {
        create: input.rows.map((row, index) => ({
          tenantId: context.tenantId,
          rowNumber: index + 1,
          rawData: row
        }))
      }
    },
    include: { rows: true }
  });
}

export async function findImportJob(context: AuthContext, jobId: string, db: ImportDb = prisma) {
  return db.importJob.findFirst({
    where: {
      id: jobId,
      // Tenant scoping decision: job polling must not disclose another tenant's import status.
      ...tenantScope(context)
    },
    include: { rows: { orderBy: { rowNumber: "asc" } } }
  });
}

export async function listTenantImportJobs(context: AuthContext, db: ImportDb = prisma) {
  return db.importJob.findMany({
    where: {
      // Tenant scoping decision: import job history includes customer-uploaded content and must stay tenant-bound.
      ...tenantScope(context)
    },
    orderBy: { createdAt: "desc" },
    include: { rows: { orderBy: { rowNumber: "asc" } } },
    take: 100
  });
}

export async function findImportJobForWorker(tenantId: string, jobId: string, db: ImportDb = prisma) {
  return db.importJob.findFirst({
    where: {
      id: jobId,
      // Tenant scoping decision: workers carry tenantId from the queued job payload.
      tenantId
    },
    include: { rows: { orderBy: { rowNumber: "asc" } } }
  });
}

export async function listQueuedImportJobs(limit = 10, db: ImportDb = prisma) {
  return db.importJob.findMany({
    where: { status: ImportStatus.QUEUED },
    orderBy: { createdAt: "asc" },
    take: limit
  });
}

export async function claimImportJobForWorker(tenantId: string, jobId: string, db: ImportDb = prisma) {
  const claimed = await db.importJob.updateMany({
    where: {
      id: jobId,
      // Tenant scoping decision: worker claims must include both tenantId and the expected queued status.
      tenantId,
      status: ImportStatus.QUEUED
    },
    data: { status: ImportStatus.RUNNING, error: null }
  });

  if (claimed.count === 0) {
    return null;
  }

  return findImportJobForWorker(tenantId, jobId, db);
}

export async function updateImportJobStatus(
  tenantId: string,
  jobId: string,
  input: {
    status: ImportStatus;
    processedRows?: number;
    successRows?: number;
    failedRows?: number;
    error?: string | null;
    completedAt?: Date;
  },
  db: ImportDb = prisma
) {
  return db.importJob.updateMany({
    where: { id: jobId, tenantId },
    data: input
  });
}

export async function updateImportRowStatus(
  tenantId: string,
  rowId: string,
  input: { status: ImportRowStatus; errors?: Prisma.InputJsonValue; entityId?: string },
  db: ImportDb = prisma
) {
  return db.importJobRow.updateMany({
    where: {
      id: rowId,
      // Tenant scoping decision: row-level updates are still tenant-owned writes.
      tenantId
    },
    data: input
  });
}

// ⚠️ SENIOR NOTE: Import row updates use updateMany so tenantId remains in the write guard.
