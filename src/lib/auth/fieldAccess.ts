/*
 * What this file does:
 * Centralizes field-level visibility decisions for CRM entities.
 * What calls it:
 * API serializers under `src/lib/serializers/*`.
 * What it calls:
 * Auth context only.
 * Junior gotcha:
 * Field masking is part of backend authorization. Hiding a field in React alone is not enough.
 */

import type { AuthContext } from "@/types/auth";

export function canViewLeadField(context: AuthContext, field: "email" | "phone" | "estimatedValue") {
  if (context.orgRole === "READ_ONLY") {
    return false;
  }

  return true;
}

export function canViewContactField(context: AuthContext, field: "email" | "phone") {
  if (context.orgRole === "READ_ONLY") {
    return false;
  }

  return true;
}

export function canViewDealField(context: AuthContext, field: "amount" | "forecastCategory" | "expectedCloseDate") {
  if (context.orgRole === "READ_ONLY") {
    return false;
  }

  return true;
}

// ⚠️ SENIOR NOTE: This is intentionally a tiny policy surface. When products add more sensitive fields, expand
// the backend serializer policy here instead of sprinkling `if (role === ...)` checks through routes.
