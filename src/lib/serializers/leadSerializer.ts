/*
 * What this file does:
 * Applies field-level masking to lead API payloads.
 * What calls it:
 * Lead routes and versioned external API routes.
 * What it calls:
 * `src/lib/auth/fieldAccess.ts`.
 * Junior gotcha:
 * Response shaping is a backend responsibility; otherwise alternate clients still see restricted fields.
 */

import { canViewLeadField } from "@/lib/auth/fieldAccess";
import type { AuthContext } from "@/types/auth";

export function serializeLead(context: AuthContext, lead: Record<string, unknown>) {
  return {
    ...lead,
    email: canViewLeadField(context, "email") ? lead.email : null,
    phone: canViewLeadField(context, "phone") ? lead.phone : null,
    estimatedValue: canViewLeadField(context, "estimatedValue") ? lead.estimatedValue : null
  };
}

export function serializeLeadListResult(
  context: AuthContext,
  result: { items: Record<string, unknown>[]; total: number; page: number; pageSize: number }
) {
  return { ...result, items: result.items.map((lead) => serializeLead(context, lead)) };
}
