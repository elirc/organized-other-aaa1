/*
 * What this file does:
 * Sends pending webhook deliveries with signing headers and retry backoff.
 * What calls it:
 * `src/worker.ts` and tests.
 * What it calls:
 * Webhook repository status writers and `fetch`.
 * Junior gotcha:
 * Webhook attempts must be idempotent and retryable; a failed HTTP call should not lose the event.
 */

import { createHmac } from "node:crypto";
import {
  claimWebhookDelivery,
  listPendingWebhookDeliveries,
  markWebhookDeliveryFailed,
  markWebhookDeliverySucceeded
} from "@/repositories/webhookRepository";

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export async function processPendingWebhookDeliveries(fetchImpl: FetchLike = fetch, limit = 25) {
  const deliveries = await listPendingWebhookDeliveries(limit);
  let processedDeliveries = 0;
  let succeeded = 0;
  let failed = 0;

  for (const delivery of deliveries) {
    const claimed = await claimWebhookDelivery(delivery.tenantId, delivery.id);
    if (!claimed) {
      continue;
    }

    processedDeliveries += 1;

    const timestamp = new Date().toISOString();
    const body = JSON.stringify({
      id: delivery.event.id,
      eventType: delivery.event.eventType,
      aggregateType: delivery.event.aggregateType,
      aggregateId: delivery.event.aggregateId,
      payload: delivery.event.payload,
      createdAt: delivery.event.createdAt
    });

    try {
      const response = await fetchImpl(delivery.subscription.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-crm-event-id": delivery.event.id,
          "x-crm-delivery-id": delivery.id,
          "x-crm-timestamp": timestamp,
          "x-crm-signature": buildWebhookSignature(delivery.subscription.secret, timestamp, body)
        },
        body
      });
      const responseBody = await response.text();

      if (response.ok) {
        succeeded += 1;
        await markWebhookDeliverySucceeded(delivery.tenantId, delivery.id, {
          responseStatus: response.status,
          responseBody: responseBody.slice(0, 2000)
        });
      } else {
        failed += 1;
        await markWebhookDeliveryFailed(delivery.tenantId, delivery.id, {
          responseStatus: response.status,
          responseBody: responseBody.slice(0, 2000),
          error: `Webhook returned ${response.status}`,
          nextAttemptAt: nextRetryAt(delivery.attemptCount + 1)
        });
      }
    } catch (error) {
      failed += 1;
      await markWebhookDeliveryFailed(delivery.tenantId, delivery.id, {
        error: error instanceof Error ? error.message : "Unknown webhook delivery error",
        nextAttemptAt: nextRetryAt(delivery.attemptCount + 1)
      });
    }
  }

  // ⚠️ SENIOR NOTE: The worker returns counts so schedulers and tests can detect stuck deliveries.
  return { processedDeliveries, succeeded, failed };
}

export function buildWebhookSignature(secret: string, timestamp: string, body: string) {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

export function nextRetryAt(attemptNumber: number) {
  const delaySeconds = Math.min(300, 2 ** attemptNumber * 10);
  return new Date(Date.now() + delaySeconds * 1000);
}
