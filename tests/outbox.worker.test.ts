import { DomainEventStatus, DomainEventType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listPendingDomainEvents: vi.fn(),
  claimDomainEvent: vi.fn(),
  markDomainEventPublished: vi.fn(),
  markDomainEventFailed: vi.fn(),
  listActiveSubscriptionsForEvent: vi.fn(),
  createWebhookDelivery: vi.fn()
}));

vi.mock("@/repositories/domainEventRepository", () => ({
  listPendingDomainEvents: mocks.listPendingDomainEvents,
  claimDomainEvent: mocks.claimDomainEvent,
  markDomainEventPublished: mocks.markDomainEventPublished,
  markDomainEventFailed: mocks.markDomainEventFailed
}));

vi.mock("@/repositories/webhookRepository", () => ({
  listActiveSubscriptionsForEvent: mocks.listActiveSubscriptionsForEvent,
  createWebhookDelivery: mocks.createWebhookDelivery
}));

import { processPendingDomainEvents } from "@/lib/jobs/outboxWorker";

describe("outbox worker claiming", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("skips events when another worker already claimed them", async () => {
    // Why this matters: outbox rows should only fan out once. This catches the subtle race where two workers
    // list the same pending event but only one is allowed to publish it.
    mocks.listPendingDomainEvents.mockResolvedValue([
      {
        id: "event_1",
        tenantId: "tenant_acme",
        status: DomainEventStatus.PENDING,
        eventType: DomainEventType.LEAD_CREATED
      }
    ]);
    mocks.claimDomainEvent.mockResolvedValue(false);

    const result = await processPendingDomainEvents();

    expect(result).toEqual({ processedEvents: 0, createdDeliveries: 0, triggeredRules: 0 });
    expect(mocks.listActiveSubscriptionsForEvent).not.toHaveBeenCalled();
    expect(mocks.markDomainEventPublished).not.toHaveBeenCalled();
  });
});
