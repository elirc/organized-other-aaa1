/*
 * What this file does:
 * Persists and claims domain events for the transactional outbox.
 * What calls it:
 * Domain services and `src/lib/jobs/outboxWorker.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Webhook delivery should not happen inside the CRM write transaction; write an outbox event instead.
 */

import { DomainEventStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type DomainEventDb = Pick<typeof prisma, "domainEvent">;

export async function createDomainEvent(
  context: AuthContext,
  input: Omit<Prisma.DomainEventUncheckedCreateInput, "tenantId">,
  db: DomainEventDb = prisma
) {
  return db.domainEvent.create({
    data: {
      ...input,
      // Tenant scoping decision: outbox events are tenant-owned because subscriptions are tenant-owned.
      tenantId: context.tenantId
    }
  });
}

export async function listPendingDomainEvents(limit = 25, db: DomainEventDb = prisma) {
  return db.domainEvent.findMany({
    where: { status: DomainEventStatus.PENDING },
    orderBy: { createdAt: "asc" },
    take: limit
  });
}

export async function claimDomainEvent(tenantId: string, eventId: string, db: DomainEventDb = prisma) {
  const claimed = await db.domainEvent.updateMany({
    where: {
      id: eventId,
      // Tenant scoping decision: outbox events are claimable only while still pending for this tenant.
      tenantId,
      status: DomainEventStatus.PENDING
    },
    data: { status: DomainEventStatus.RUNNING, error: null }
  });

  return claimed.count > 0;
}

export async function markDomainEventPublished(tenantId: string, eventId: string, db: DomainEventDb = prisma) {
  return db.domainEvent.updateMany({
    where: { id: eventId, tenantId, status: DomainEventStatus.RUNNING },
    data: { status: DomainEventStatus.PUBLISHED, publishedAt: new Date(), error: null }
  });
}

export async function markDomainEventFailed(
  tenantId: string,
  eventId: string,
  error: string,
  db: DomainEventDb = prisma
) {
  return db.domainEvent.updateMany({
    where: { id: eventId, tenantId, status: DomainEventStatus.RUNNING },
    data: { status: DomainEventStatus.FAILED, error }
  });
}

export async function listTenantDomainEvents(context: AuthContext, db: DomainEventDb = prisma) {
  return db.domainEvent.findMany({
    where: tenantScope(context),
    orderBy: { createdAt: "desc" },
    take: 100
  });
}

export async function retryDomainEvent(context: AuthContext, eventId: string, db: DomainEventDb = prisma) {
  return db.domainEvent.updateMany({
    where: {
      id: eventId,
      // Tenant scoping decision: replay resets only failed events in the active tenant.
      ...tenantScope(context),
      status: DomainEventStatus.FAILED
    },
    data: {
      status: DomainEventStatus.PENDING,
      error: null,
      publishedAt: null
    }
  });
}

// ⚠️ SENIOR NOTE: Events are marked published after delivery rows are created, not after webhooks succeed.
