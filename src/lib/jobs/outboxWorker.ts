/*
 * What this file does:
 * Converts pending domain outbox events into workflow side effects and durable webhook delivery rows.
 * What calls it:
 * `src/worker.ts` and tests.
 * What it calls:
 * Domain event, webhook, and workflow services/repositories.
 * Junior gotcha:
 * An outbox event is not the same as a delivered webhook; workflow actions and delivery retries are separate.
 */

import {
  claimDomainEvent,
  listPendingDomainEvents,
  markDomainEventFailed,
  markDomainEventPublished
} from "@/repositories/domainEventRepository";
import { createWebhookDelivery, listActiveSubscriptionsForEvent } from "@/repositories/webhookRepository";
import { applyWorkflowRulesForEvent } from "@/services/workflowRuleService";

export async function processPendingDomainEvents(limit = 25) {
  const events = await listPendingDomainEvents(limit);
  let processedEvents = 0;
  let createdDeliveries = 0;
  let triggeredRules = 0;

  for (const event of events) {
    const claimed = await claimDomainEvent(event.tenantId, event.id);
    if (!claimed) {
      continue;
    }

    processedEvents += 1;

    try {
      const workflowResult = await applyWorkflowRulesForEvent(event);
      triggeredRules += workflowResult.triggeredRules;

      const subscriptions = await listActiveSubscriptionsForEvent(event.tenantId, event.eventType);

      for (const subscription of subscriptions) {
        await createWebhookDelivery(event.tenantId, {
          eventId: event.id,
          subscriptionId: subscription.id
        });
        createdDeliveries += 1;
      }

      await markDomainEventPublished(event.tenantId, event.id);
    } catch (error) {
      await markDomainEventFailed(
        event.tenantId,
        event.id,
        error instanceof Error ? error.message : "Unknown outbox processing error"
      );
    }
  }

  // ⚠️ SENIOR NOTE: Creating zero deliveries is still a successful publish when no tenant subscriptions match.
  return { processedEvents, createdDeliveries, triggeredRules };
}
