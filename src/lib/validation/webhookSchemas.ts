/*
 * What this file does:
 * Validates webhook subscription API payloads.
 * What calls it:
 * `src/app/api/webhooks/route.ts` and `src/services/webhookService.ts`.
 * What it calls:
 * Zod and Prisma enums.
 * Junior gotcha:
 * Webhook subscriptions need allowlisted event types; arbitrary strings become impossible to reason about.
 */

import { DomainEventType } from "@prisma/client";
import { z } from "zod";

export const createWebhookSubscriptionSchema = z.object({
  url: z.string().url().refine((url) => url.startsWith("https://"), {
    message: "Webhook URLs must use https"
  }),
  eventTypes: z.array(z.nativeEnum(DomainEventType)).min(1).max(20),
  secret: z.string().min(16).max(200).optional()
});

// ⚠️ SENIOR NOTE: Localhost webhooks are intentionally not accepted; production systems should avoid SSRF risk.
