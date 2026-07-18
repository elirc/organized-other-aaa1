/*
 * What this file does:
 * Exposes webhook subscription list and create endpoints.
 * What calls it:
 * Tenant admin settings UI and external REST clients.
 * What it calls:
 * `withAuth`, webhook validation, and `src/services/webhookService.ts`.
 * Junior gotcha:
 * Webhook configuration is tenant admin data and must not be writable by normal sales reps.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createWebhookSubscriptionSchema } from "@/lib/validation/webhookSchemas";
import * as webhookService from "@/services/webhookService";

export async function GET(request: NextRequest) {
  return withAuth(request, "webhook:manage", async (context) => {
    const subscriptions = await webhookService.listWebhookSubscriptions(context);
    return ok(subscriptions);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "webhook:manage", async (context) => {
    const input = createWebhookSubscriptionSchema.parse(await readJson(request));
    const subscription = await webhookService.createWebhookSubscription(context, input);

    // ⚠️ SENIOR NOTE: The route never delivers a test webhook inline; delivery belongs to the worker.
    return created(subscription);
  });
}
