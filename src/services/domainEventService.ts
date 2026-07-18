/*
 * What this file does:
 * Provides a small service boundary for writing transactional outbox events.
 * What calls it:
 * Domain services such as lead, deal, import, and merge workflows.
 * What it calls:
 * `src/repositories/domainEventRepository.ts`.
 * Junior gotcha:
 * Emitting a webhook directly from a domain service couples CRM writes to unreliable external systems.
 */

import { DomainEventType, EntityType, Prisma } from "@prisma/client";
import { createDomainEvent } from "@/repositories/domainEventRepository";
import type { AuthContext } from "@/types/auth";

export async function emitDomainEvent(
  context: AuthContext,
  input: {
    eventType: DomainEventType;
    aggregateType?: EntityType;
    aggregateId?: string;
    payload: Prisma.InputJsonValue;
  },
  db?: Parameters<typeof createDomainEvent>[2]
) {
  return createDomainEvent(
    context,
    {
      eventType: input.eventType,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      payload: input.payload
    },
    db
  );
}

// ⚠️ SENIOR NOTE: This does not deliver anything. Workers turn outbox rows into webhook deliveries later.
