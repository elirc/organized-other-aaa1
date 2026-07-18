/*
 * What this file does:
 * Applies field-level masking to deal API payloads.
 * What calls it:
 * Deal routes and versioned external API routes.
 * What it calls:
 * `src/lib/auth/fieldAccess.ts` and the contact serializer for nested contact data.
 * Junior gotcha:
 * Hiding `amount` in one page is not field-level security if the API still returns the raw value.
 */

import { canViewDealField } from "@/lib/auth/fieldAccess";
import { serializeContact } from "@/lib/serializers/contactSerializer";
import type { AuthContext } from "@/types/auth";

export function serializeDeal(context: AuthContext, deal: Record<string, unknown>) {
  return {
    ...deal,
    amount: canViewDealField(context, "amount") ? deal.amount : null,
    forecastCategory: canViewDealField(context, "forecastCategory") ? deal.forecastCategory : null,
    expectedCloseDate: canViewDealField(context, "expectedCloseDate") ? deal.expectedCloseDate : null,
    contact:
      deal.contact && typeof deal.contact === "object" ? serializeContact(context, deal.contact as Record<string, unknown>) : deal.contact
  };
}

export function serializeDealListResult(
  context: AuthContext,
  result: { items: Record<string, unknown>[]; total: number; page: number; pageSize: number }
) {
  return { ...result, items: result.items.map((deal) => serializeDeal(context, deal)) };
}
