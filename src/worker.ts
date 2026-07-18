/*
 * What this file does:
 * Runs CRM background processors as a separate Node process.
 * What calls it:
 * `npm run worker` for a loop or `npm run worker:once` for one pass.
 * What it calls:
 * Import/export processors, outbox workflow processing, reminder processing, webhook delivery processing, observability helpers, and Prisma disconnect.
 * Junior gotcha:
 * A worker is not a route handler; it must rebuild auth context and persist retry state from the database.
 */

import { prisma } from "@/lib/db/prisma";
import { processPendingExportJobs } from "@/lib/jobs/exportQueue";
import { processPendingImportJobs } from "@/lib/jobs/importQueue";
import { processPendingDomainEvents } from "@/lib/jobs/outboxWorker";
import { processPendingReminders } from "@/lib/jobs/reminderWorker";
import { processPendingWebhookDeliveries } from "@/lib/jobs/webhookDeliveryWorker";
import { logError, logInfo } from "@/lib/observability/logger";
import { incrementCounter, recordDuration } from "@/lib/observability/metrics";

const once = process.argv.includes("--once");
const intervalMs = Number(process.env.CRM_WORKER_INTERVAL_MS ?? 5000);

async function runOnce() {
  const startedAt = Date.now();

  const [imports, exports, outbox, reminders, webhooks] = await Promise.all([
    processPendingImportJobs(),
    processPendingExportJobs(),
    processPendingDomainEvents(),
    processPendingReminders(),
    processPendingWebhookDeliveries()
  ]);

  const durationMs = Date.now() - startedAt;
  incrementCounter("worker.runs.total");
  recordDuration("worker.runs.duration", durationMs);

  return { imports, exports, outbox, reminders, webhooks, durationMs };
}

async function main() {
  if (once) {
    const result = await runOnce();
    logInfo("worker.run.once.completed", result);
    return;
  }

  logInfo("worker.started", { intervalMs });
  for (;;) {
    try {
      const result = await runOnce();
      logInfo("worker.run.completed", result);
    } catch (error) {
      incrementCounter("worker.runs.errors");
      logError("worker.run.failed", error);
    }

    await sleep(intervalMs);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main()
  .catch((error) => {
    incrementCounter("worker.process.errors");
    logError("worker.process.failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (once) {
      await prisma.$disconnect();
    }
  });

// ⚠️ SENIOR NOTE: This worker is intentionally simple. Production workers need heartbeats and graceful shutdown.
