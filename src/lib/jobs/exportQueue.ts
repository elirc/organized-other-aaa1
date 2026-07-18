/*
 * What this file does:
 * Provides export job processors for the standalone worker.
 * What calls it:
 * `src/services/exportService.ts` queues jobs; `src/worker.ts` processes queued jobs.
 * What it calls:
 * Worker context resolution, deal repository reads, and export job status updates.
 * Junior gotcha:
 * Long CSV exports should not run inside the request/response lifecycle.
 */

import { EntityType, ExportStatus } from "@prisma/client";
import { buildWorkerAuthContext } from "@/lib/jobs/workerContext";
import { listDeals } from "@/repositories/dealRepository";
import {
  claimExportJobForWorker,
  findExportJobForWorker,
  listQueuedExportJobs,
  updateExportJobStatus
} from "@/repositories/exportRepository";
import type { AuthContext } from "@/types/auth";
import type { FilterGroupInput } from "@/types/domain";

const generatedExports = new Map<string, string>();

export function enqueueDealExportJob(context: AuthContext, jobId: string, filters?: FilterGroupInput) {
  if (process.env.CRM_INLINE_WORKER === "true") {
    const jobContext = { ...context };
    setTimeout(() => {
      void processDealExport(jobContext, jobId, filters);
    }, 0);
  }
}

export async function processPendingExportJobs(limit = 10) {
  const jobs = await listQueuedExportJobs(limit);
  let processedExports = 0;

  for (const job of jobs) {
    const claimedJob = await claimExportJobForWorker(job.tenantId, job.id);
    if (!claimedJob) {
      continue;
    }

    const context = await buildWorkerAuthContext(claimedJob.tenantId, claimedJob.requestedById);
    await runDealExport(context, claimedJob, claimedJob.filters as FilterGroupInput | undefined);
    processedExports += 1;
  }

  return { processedExports };
}

export async function processDealExport(context: AuthContext, jobId: string, filters?: FilterGroupInput) {
  const job = await claimExportJobForWorker(context.tenantId, jobId);
  if (!job) {
    return { skipped: true };
  }

  return runDealExport(context, job, filters);
}

async function runDealExport(
  context: AuthContext,
  job: NonNullable<Awaited<ReturnType<typeof findExportJobForWorker>>>,
  filters?: FilterGroupInput
) {
  try {
    const result = await listDeals(context, {
      entityType: EntityType.DEAL,
      page: 1,
      pageSize: 1000,
      sort: { field: "createdAt", direction: "desc" },
      filters: filters ?? (job.filters as FilterGroupInput | undefined)
    });

    const csv = serializeDealsToCsv(result.items);
    generatedExports.set(job.id, csv);

    await updateExportJobStatus(context.tenantId, job.id, {
      status: ExportStatus.COMPLETED,
      downloadUrl: `/api/exports/deals/${job.id}/download`,
      resultData: csv,
      completedAt: new Date()
    });

    return { status: ExportStatus.COMPLETED };
  } catch (error) {
    await updateExportJobStatus(context.tenantId, job.id, {
      status: ExportStatus.FAILED,
      error: error instanceof Error ? error.message : "Unknown export error"
    });

    return { status: ExportStatus.FAILED };
  }
}

export function getGeneratedExport(jobId: string) {
  return generatedExports.get(jobId);
}

function serializeDealsToCsv(deals: Array<{ id: string; name: string; amount: unknown; status: string }>) {
  const header = ["id", "name", "amount", "status"];
  const rows = deals.map((deal) => [
    deal.id,
    escapeCsv(deal.name),
    String(deal.amount),
    deal.status
  ]);

  // ⚠️ SENIOR NOTE: CSV is stored on the job row for local learning. Production should write to object storage
  // and return a signed URL instead of keeping large payloads in Postgres.
  return [header, ...rows].map((row) => row.join(",")).join("\n");
}

function escapeCsv(value: string) {
  if (!/[",\n]/.test(value)) {
    return value;
  }

  return `"${value.replaceAll('"', '""')}"`;
}
