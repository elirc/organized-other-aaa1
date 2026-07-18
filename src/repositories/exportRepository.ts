/*
 * What this file does:
 * Persists export job state and worker claim transitions for asynchronous CRM exports.
 * What calls it:
 * `src/services/exportService.ts` and `src/lib/jobs/exportQueue.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Export jobs must be tenant-scoped just like the data they eventually read.
 */

import { ExportStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type ExportDb = Pick<typeof prisma, "exportJob">;

export async function createExportJob(
  context: AuthContext,
  input: Omit<Prisma.ExportJobUncheckedCreateInput, "tenantId" | "requestedById">,
  db: ExportDb = prisma
) {
  return db.exportJob.create({
    data: {
      ...input,
      // Tenant scoping decision: export tenant and requester come from AuthContext, never request JSON.
      tenantId: context.tenantId,
      requestedById: context.userId
    }
  });
}

export async function findExportJob(context: AuthContext, jobId: string, db: ExportDb = prisma) {
  return db.exportJob.findFirst({
    where: {
      id: jobId,
      // Tenant scoping decision: export status polling must not reveal another tenant's job IDs.
      ...tenantScope(context)
    }
  });
}

export async function listTenantExportJobs(context: AuthContext, db: ExportDb = prisma) {
  return db.exportJob.findMany({
    where: {
      // Tenant scoping decision: export runs are tenant-owned operational artifacts.
      ...tenantScope(context)
    },
    orderBy: { createdAt: "desc" },
    take: 100
  });
}

export async function listQueuedExportJobs(limit = 10, db: ExportDb = prisma) {
  return db.exportJob.findMany({
    where: { status: ExportStatus.QUEUED },
    orderBy: { createdAt: "asc" },
    take: limit
  });
}

export async function claimExportJobForWorker(tenantId: string, jobId: string, db: ExportDb = prisma) {
  const claimed = await db.exportJob.updateMany({
    where: {
      id: jobId,
      // Tenant scoping decision: export claims require both tenant and queued status so only one worker wins.
      tenantId,
      status: ExportStatus.QUEUED
    },
    data: { status: ExportStatus.RUNNING, error: null }
  });

  if (claimed.count === 0) {
    return null;
  }

  return findExportJobForWorker(tenantId, jobId, db);
}

export async function findExportJobForWorker(tenantId: string, jobId: string, db: ExportDb = prisma) {
  return db.exportJob.findFirst({
    where: {
      id: jobId,
      // Tenant scoping decision: workers load export job details by tenant from the durable job row.
      tenantId
    }
  });
}

export async function updateExportJobStatus(
  tenantId: string,
  jobId: string,
  input: { status: ExportStatus; downloadUrl?: string; resultData?: string; error?: string | null; completedAt?: Date },
  db: ExportDb = prisma
) {
  return db.exportJob.updateMany({
    where: {
      id: jobId,
      // Tenant scoping decision: background workers carry tenantId from the queued job payload.
      tenantId
    },
    data: input
  });
}

// ⚠️ SENIOR NOTE: Claims now guard the start of work, but replay and lease-expiry semantics still belong to a
// later operational hardening phase.
