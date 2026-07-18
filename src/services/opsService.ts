/*
 * What this file does:
 * Provides tenant-scoped operational views and retry commands for async pipelines.
 * What calls it:
 * Ops API routes under `src/app/api/ops/*`.
 * What it calls:
 * Import/export/outbox/webhook repositories and audit logging.
 * Junior gotcha:
 * Ops endpoints are still product features; they need tenant scoping and auditability just like CRUD routes.
 */

import { writeAuditLog } from "@/repositories/auditLogRepository";
import { listTenantDomainEvents, retryDomainEvent } from "@/repositories/domainEventRepository";
import { listTenantExportJobs } from "@/repositories/exportRepository";
import { listTenantImportJobs } from "@/repositories/importRepository";
import { listTenantWebhookDeliveries, retryWebhookDelivery } from "@/repositories/webhookRepository";
import type { AuthContext } from "@/types/auth";

export async function listImportOperations(context: AuthContext) {
  return listTenantImportJobs(context);
}

export async function listExportOperations(context: AuthContext) {
  return listTenantExportJobs(context);
}

export async function listOutboxOperations(context: AuthContext) {
  return listTenantDomainEvents(context);
}

export async function retryOutboxOperation(context: AuthContext, eventId: string) {
  await retryDomainEvent(context, eventId);
  await writeAuditLog(context, {
    action: "ops.outbox_retried",
    metadata: { eventId }
  });

  return { id: eventId, retried: true };
}

export async function listWebhookOperations(context: AuthContext) {
  return listTenantWebhookDeliveries(context);
}

export async function retryWebhookOperation(context: AuthContext, deliveryId: string) {
  await retryWebhookDelivery(context, deliveryId);
  await writeAuditLog(context, {
    action: "ops.webhook_retried",
    metadata: { deliveryId }
  });

  return { id: deliveryId, retried: true };
}

// ⚠️ SENIOR NOTE: Retry commands audit operator actions because “who replayed this broken integration” is a
// very real production question once background systems get noisy.
