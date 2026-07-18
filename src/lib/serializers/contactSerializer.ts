/*
 * What this file does:
 * Applies field-level masking to contact API payloads.
 * What calls it:
 * Contact routes and nested contact serializers.
 * What it calls:
 * `src/lib/auth/fieldAccess.ts`.
 * Junior gotcha:
 * Contact PII should be masked at the transport boundary, not only hidden in one UI component.
 */

import { canViewContactField } from "@/lib/auth/fieldAccess";
import type { AuthContext } from "@/types/auth";

export function serializeContact(context: AuthContext, contact: Record<string, unknown>) {
  return {
    ...contact,
    email: canViewContactField(context, "email") ? contact.email : null,
    phone: canViewContactField(context, "phone") ? contact.phone : null
  };
}

export function serializeContactListResult(
  context: AuthContext,
  result: { items: Record<string, unknown>[]; total: number; page: number; pageSize: number }
) {
  return { ...result, items: result.items.map((contact) => serializeContact(context, contact)) };
}
