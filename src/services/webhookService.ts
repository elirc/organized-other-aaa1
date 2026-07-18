/*
 * What this file does:
 * Owns webhook subscription creation and listing.
 * What calls it:
 * `src/app/api/webhooks/route.ts`.
 * What it calls:
 * Webhook and audit repositories.
 * Junior gotcha:
 * Webhook secrets must be server-controlled; clients should not be able to infer signing keys later.
 */

import { randomBytes } from "node:crypto";
import { createWebhookSubscriptionSchema } from "@/lib/validation/webhookSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as webhookRepository from "@/repositories/webhookRepository";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateWebhookSubscriptionInput = z.infer<typeof createWebhookSubscriptionSchema>;

export async function listWebhookSubscriptions(context: AuthContext) {
  return webhookRepository.listWebhookSubscriptions(context);
}

export async function createWebhookSubscription(context: AuthContext, input: CreateWebhookSubscriptionInput) {
  const secret = input.secret ?? randomBytes(32).toString("hex");
  const subscription = await webhookRepository.createWebhookSubscription(context, {
    url: input.url,
    eventTypes: input.eventTypes,
    secret
  });

  await writeAuditLog(context, {
    action: "webhook.subscription_created",
    metadata: { subscriptionId: subscription.id, eventTypes: input.eventTypes, url: input.url }
  });

  // ⚠️ SENIOR NOTE: The API returns the secret once. A production UI would display it only at creation time.
  return subscription;
}
