/*
 * What this file does:
 * Resolves and validates record ownership assignments inside a tenant.
 * What calls it:
 * Lead, contact, and deal services.
 * What it calls:
 * `src/repositories/membershipRepository.ts` and auth error helpers.
 * Junior gotcha:
 * Letting sales reps assign records to arbitrary users bypasses visibility and accountability rules.
 */

import { forbidden, badRequest } from "@/lib/http/errors";
import { findMembershipForUser } from "@/repositories/membershipRepository";
import type { AuthContext } from "@/types/auth";

export async function resolveAssignableOwner(context: AuthContext, requestedOwnerId?: string) {
  if (!requestedOwnerId || requestedOwnerId === context.userId) {
    return context.userId;
  }

  if (context.visibility === "owned") {
    throw forbidden("Sales reps can only assign records to themselves");
  }

  const membership = await findMembershipForUser(context, requestedOwnerId);
  if (!membership) {
    throw badRequest("Assigned owner must belong to the active tenant");
  }

  // ⚠️ SENIOR NOTE: The check is tenant membership, not user existence. A valid user in another customer org
  // must not become an owner of this tenant's records.
  return requestedOwnerId;
}
