/*
 * What this file does:
 * Reads tenant membership records for ownership and assignment checks.
 * What calls it:
 * Lead, contact, and deal services when a request assigns an owner.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Checking that a user exists is not enough; the user must belong to the active tenant.
 */

import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type MembershipDb = Pick<typeof prisma, "tenantMembership">;

export async function findMembershipForUser(context: AuthContext, userId: string, db: MembershipDb = prisma) {
  return db.tenantMembership.findFirst({
    where: {
      userId,
      // Tenant scoping decision: record assignment can target only users in the active tenant.
      ...tenantScope(context)
    }
  });
}

// ⚠️ SENIOR NOTE: Ownership checks belong on membership, not `User`, because one user can belong to many
// tenants with different roles.
