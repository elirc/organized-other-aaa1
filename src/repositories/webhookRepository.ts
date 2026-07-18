/*
 * What this file does:
 * Persists webhook subscriptions, durable delivery attempts, and worker claim transitions.
 * What calls it:
 * `src/services/webhookService.ts`, `src/lib/jobs/outboxWorker.ts`, and `src/lib/jobs/webhookDeliveryWorker.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Webhook delivery state must be durable; in-memory retry counters disappear on process restart.
 */

import { DomainEventType, Prisma, WebhookDeliveryStatus, WebhookSubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type WebhookDb = Pick<typeof prisma, "webhookSubscription" | "webhookDelivery">;

export async function createWebhookSubscription(
  context: AuthContext,
  input: Omit<Prisma.WebhookSubscriptionUncheckedCreateInput, "tenantId" | "createdById">,
  db: WebhookDb = prisma
) {
  return db.webhookSubscription.create({
    data: {
      ...input,
      // Tenant scoping decision: subscriptions are tenant configuration created by the current actor.
      tenantId: context.tenantId,
      createdById: context.userId
    }
  });
}

export async function listWebhookSubscriptions(context: AuthContext, db: WebhookDb = prisma) {
  return db.webhookSubscription.findMany({
    where: tenantScope(context),
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      url: true,
      eventTypes: true,
      status: true,
      createdAt: true,
      updatedAt: true
    }
  });
}

export async function listActiveSubscriptionsForEvent(
  tenantId: string,
  eventType: DomainEventType,
  db: WebhookDb = prisma
) {
  return db.webhookSubscription.findMany({
    where: {
      tenantId,
      status: WebhookSubscriptionStatus.ACTIVE,
      eventTypes: { has: eventType }
    }
  });
}

export async function createWebhookDelivery(
  tenantId: string,
  input: Omit<Prisma.WebhookDeliveryUncheckedCreateInput, "tenantId">,
  db: WebhookDb = prisma
) {
  return db.webhookDelivery.upsert({
    where: {
      eventId_subscriptionId: {
        eventId: input.eventId,
        subscriptionId: input.subscriptionId
      }
    },
    update: {},
    create: {
      ...input,
      // Tenant scoping decision: delivery rows inherit tenant from the event, not from subscription input.
      tenantId
    }
  });
}

export async function listPendingWebhookDeliveries(limit = 25, db: WebhookDb = prisma) {
  return db.webhookDelivery.findMany({
    where: {
      status: { in: [WebhookDeliveryStatus.PENDING, WebhookDeliveryStatus.FAILED] },
      nextAttemptAt: { lte: new Date() },
      attemptCount: { lt: 5 }
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    include: {
      event: true,
      subscription: true
    }
  });
}

export async function claimWebhookDelivery(tenantId: string, deliveryId: string, db: WebhookDb = prisma) {
  const claimed = await db.webhookDelivery.updateMany({
    where: {
      id: deliveryId,
      // Tenant scoping decision: a delivery is claimable only while pending/retryable for this tenant.
      tenantId,
      status: { in: [WebhookDeliveryStatus.PENDING, WebhookDeliveryStatus.FAILED] },
      nextAttemptAt: { lte: new Date() },
      attemptCount: { lt: 5 }
    },
    data: { status: WebhookDeliveryStatus.RUNNING, lastAttemptAt: new Date() }
  });

  return claimed.count > 0;
}

export async function markWebhookDeliverySucceeded(
  tenantId: string,
  deliveryId: string,
  input: { responseStatus: number; responseBody?: string },
  db: WebhookDb = prisma
) {
  return db.webhookDelivery.updateMany({
    where: { id: deliveryId, tenantId, status: WebhookDeliveryStatus.RUNNING },
    data: {
      status: WebhookDeliveryStatus.SUCCEEDED,
      responseStatus: input.responseStatus,
      responseBody: input.responseBody,
      error: null
    }
  });
}

export async function markWebhookDeliveryFailed(
  tenantId: string,
  deliveryId: string,
  input: { error: string; responseStatus?: number; responseBody?: string; nextAttemptAt: Date },
  db: WebhookDb = prisma
) {
  return db.webhookDelivery.updateMany({
    where: { id: deliveryId, tenantId, status: WebhookDeliveryStatus.RUNNING },
    data: {
      status: WebhookDeliveryStatus.FAILED,
      responseStatus: input.responseStatus,
      responseBody: input.responseBody,
      error: input.error,
      attemptCount: { increment: 1 },
      nextAttemptAt: input.nextAttemptAt
    }
  });
}

export async function listTenantWebhookDeliveries(context: AuthContext, db: WebhookDb = prisma) {
  return db.webhookDelivery.findMany({
    where: {
      // Tenant scoping decision: delivery history includes customer integration metadata and stays tenant-scoped.
      ...tenantScope(context)
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      event: true,
      subscription: {
        select: {
          id: true,
          url: true,
          status: true
        }
      }
    }
  });
}

export async function retryWebhookDelivery(context: AuthContext, deliveryId: string, db: WebhookDb = prisma) {
  return db.webhookDelivery.updateMany({
    where: {
      id: deliveryId,
      // Tenant scoping decision: manual retries only requeue failed deliveries inside the active tenant.
      ...tenantScope(context),
      status: WebhookDeliveryStatus.FAILED
    },
    data: {
      status: WebhookDeliveryStatus.PENDING,
      error: null,
      nextAttemptAt: new Date()
    }
  });
}

// ⚠️ SENIOR NOTE: Delivery status writes always include tenantId because workers process many tenants.
