import { DomainEventType, WebhookDeliveryStatus, WebhookSubscriptionStatus } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listPendingWebhookDeliveries: vi.fn(),
  claimWebhookDelivery: vi.fn(),
  markWebhookDeliverySucceeded: vi.fn(),
  markWebhookDeliveryFailed: vi.fn()
}));

vi.mock("@/repositories/webhookRepository", () => ({
  listPendingWebhookDeliveries: mocks.listPendingWebhookDeliveries,
  claimWebhookDelivery: mocks.claimWebhookDelivery,
  markWebhookDeliverySucceeded: mocks.markWebhookDeliverySucceeded,
  markWebhookDeliveryFailed: mocks.markWebhookDeliveryFailed
}));

import {
  buildWebhookSignature,
  processPendingWebhookDeliveries
} from "@/lib/jobs/webhookDeliveryWorker";

describe("webhook delivery worker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("signs webhook payloads deterministically", () => {
    // Why this matters: subscribers need a stable signature contract to verify authenticity.
    expect(buildWebhookSignature("secret", "2026-04-23T00:00:00.000Z", "{\"ok\":true}")).toBe(
      "sha256=b7faf7fd308f43f3f0d2a3f1d66424c5791c6ea93d45e75ab9a22c00c0c9f261"
    );
  });

  it("marks a delivery succeeded after a 2xx subscriber response", async () => {
    // Why this matters: this covers the worker path that route tests never touch: claim delivery, POST signed
    // payload, persist outcome. Without this, webhooks can silently stall.
    mocks.listPendingWebhookDeliveries.mockResolvedValue([
      {
        id: "delivery_1",
        tenantId: "tenant_acme",
        attemptCount: 0,
        status: WebhookDeliveryStatus.PENDING,
        event: {
          id: "event_1",
          eventType: DomainEventType.LEAD_CREATED,
          aggregateType: "LEAD",
          aggregateId: "lead_1",
          payload: { leadId: "lead_1" },
          createdAt: new Date("2026-04-23T00:00:00.000Z")
        },
        subscription: {
          id: "subscription_1",
          url: "https://example.com/webhook",
          secret: "secret",
          status: WebhookSubscriptionStatus.ACTIVE
        }
      }
    ]);
    mocks.claimWebhookDelivery.mockResolvedValue(true);
    const fetchImpl = vi.fn(async () => new Response("ok", { status: 200 }));

    const result = await processPendingWebhookDeliveries(fetchImpl);

    expect(result).toMatchObject({ processedDeliveries: 1, succeeded: 1, failed: 0 });
    expect(mocks.claimWebhookDelivery).toHaveBeenCalledWith("tenant_acme", "delivery_1");
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://example.com/webhook",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-crm-event-id": "event_1",
          "x-crm-delivery-id": "delivery_1"
        })
      })
    );
    expect(mocks.markWebhookDeliverySucceeded).toHaveBeenCalled();
  });

  it("skips a delivery when another worker already claimed it", async () => {
    // Why this matters: retryable webhooks are especially prone to duplicate sends. This catches the worker path
    // that must give up cleanly when it loses the claim race.
    mocks.listPendingWebhookDeliveries.mockResolvedValue([
      {
        id: "delivery_1",
        tenantId: "tenant_acme",
        attemptCount: 0,
        status: WebhookDeliveryStatus.PENDING,
        event: {
          id: "event_1",
          eventType: DomainEventType.LEAD_CREATED,
          aggregateType: "LEAD",
          aggregateId: "lead_1",
          payload: { leadId: "lead_1" },
          createdAt: new Date("2026-04-23T00:00:00.000Z")
        },
        subscription: {
          id: "subscription_1",
          url: "https://example.com/webhook",
          secret: "secret",
          status: WebhookSubscriptionStatus.ACTIVE
        }
      }
    ]);
    mocks.claimWebhookDelivery.mockResolvedValue(false);
    const fetchImpl = vi.fn();

    const result = await processPendingWebhookDeliveries(fetchImpl as never);

    expect(result).toMatchObject({ processedDeliveries: 0, succeeded: 0, failed: 0 });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(mocks.markWebhookDeliverySucceeded).not.toHaveBeenCalled();
    expect(mocks.markWebhookDeliveryFailed).not.toHaveBeenCalled();
  });
});
