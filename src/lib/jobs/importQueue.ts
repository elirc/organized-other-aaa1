/*
 * What this file does:
 * Provides lead import job processors for the standalone worker.
 * What calls it:
 * `src/services/importService.ts` queues jobs; `src/worker.ts` processes queued jobs.
 * What it calls:
 * Worker context resolution, import repository, lead service, row validation, and outbox events.
 * Junior gotcha:
 * Bulk import should not run inside the request that uploads the CSV.
 */

import { DomainEventType, EntityType, ImportRowStatus, ImportStatus } from "@prisma/client";
import { buildWorkerAuthContext } from "@/lib/jobs/workerContext";
import { createLeadSchema } from "@/lib/validation/leadSchemas";
import {
  claimImportJobForWorker,
  findImportJobForWorker,
  listQueuedImportJobs,
  updateImportJobStatus,
  updateImportRowStatus
} from "@/repositories/importRepository";
import { emitDomainEvent } from "@/services/domainEventService";
import { createLead } from "@/services/leadService";
import type { AuthContext } from "@/types/auth";

type LeadColumnMapping = {
  firstName: string;
  lastName: string;
  email?: string;
  companyName?: string;
  phone?: string;
  source?: string;
  estimatedValue?: string;
};

export function enqueueImportJob(context: AuthContext, jobId: string) {
  if (process.env.CRM_INLINE_WORKER === "true") {
    const jobContext = { ...context };
    setTimeout(() => {
      void processImportJob(jobContext, jobId);
    }, 0);
  }
}

export async function processPendingImportJobs(limit = 10) {
  const jobs = await listQueuedImportJobs(limit);
  let processedImports = 0;

  for (const job of jobs) {
    const claimedJob = await claimImportJobForWorker(job.tenantId, job.id);
    if (!claimedJob) {
      continue;
    }

    const context = await buildWorkerAuthContext(claimedJob.tenantId, claimedJob.requestedById);
    await runImportJob(context, claimedJob);
    processedImports += 1;
  }

  return { processedImports };
}

export async function processImportJob(context: AuthContext, jobId: string) {
  const job = await claimImportJobForWorker(context.tenantId, jobId);
  if (!job) {
    return { processedRows: 0, successRows: 0, failedRows: 0, skipped: true };
  }

  return runImportJob(context, job);
}

async function runImportJob(
  context: AuthContext,
  job: NonNullable<Awaited<ReturnType<typeof findImportJobForWorker>>>
) {
  let processedRows = 0;
  let successRows = 0;
  let failedRows = 0;

  try {
    if (job.entityType !== EntityType.LEAD) {
      throw new Error("Unsupported import job");
    }

    const mapping = job.columnMapping as LeadColumnMapping;

    for (const row of job.rows) {
      processedRows += 1;
      try {
        const raw = row.rawData as Record<string, string>;
        const input = createLeadSchema.parse({
          firstName: raw[mapping.firstName],
          lastName: raw[mapping.lastName],
          email: mapping.email ? raw[mapping.email] || undefined : undefined,
          companyName: mapping.companyName ? raw[mapping.companyName] || undefined : undefined,
          phone: mapping.phone ? raw[mapping.phone] || undefined : undefined,
          source: mapping.source ? raw[mapping.source] || undefined : undefined,
          estimatedValue: mapping.estimatedValue ? raw[mapping.estimatedValue] || undefined : undefined
        });

        const lead = await createLead(context, input);
        successRows += 1;
        await updateImportRowStatus(context.tenantId, row.id, {
          status: ImportRowStatus.IMPORTED,
          entityId: lead.id
        });
      } catch (error) {
        failedRows += 1;
        await updateImportRowStatus(context.tenantId, row.id, {
          status: ImportRowStatus.FAILED,
          errors: [{ message: error instanceof Error ? error.message : "Unknown row error" }]
        });
      }
    }

    const finalStatus = failedRows > 0 ? ImportStatus.FAILED : ImportStatus.COMPLETED;
    const completedAt = new Date();

    await updateImportJobStatus(context.tenantId, job.id, {
      status: finalStatus,
      processedRows,
      successRows,
      failedRows,
      completedAt
    });

    try {
      await emitDomainEvent(context, {
        eventType: DomainEventType.IMPORT_COMPLETED,
        payload: { importJobId: job.id, processedRows, successRows, failedRows }
      });
    } catch (error) {
      // We keep the completed/partial-failure status because the rows already finished. Losing the follow-up
      // event is an ops problem, but rewriting the whole job to FAILED would lie about what happened.
      await updateImportJobStatus(context.tenantId, job.id, {
        status: finalStatus,
        processedRows,
        successRows,
        failedRows,
        error: `Completion event was not queued: ${error instanceof Error ? error.message : "Unknown event error"}`,
        completedAt
      });
    }

    return { processedRows, successRows, failedRows, status: finalStatus };
  } catch (error) {
    await updateImportJobStatus(context.tenantId, job.id, {
      status: ImportStatus.FAILED,
      processedRows,
      successRows,
      failedRows,
      error: error instanceof Error ? error.message : "Unknown import error",
      completedAt: new Date()
    });

    return { processedRows, successRows, failedRows, status: ImportStatus.FAILED };
  }
}

// ⚠️ SENIOR NOTE: This file now exposes processors. `src/worker.ts` owns scheduling and retry loops.
