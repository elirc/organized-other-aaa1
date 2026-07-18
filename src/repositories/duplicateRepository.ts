/*
 * What this file does:
 * Runs tenant-scoped duplicate candidate searches for CRM records.
 * What calls it:
 * `src/services/duplicateService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Duplicate search is still data access; it must not scan or return another tenant's contacts or leads.
 */

import { EntityType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { notDeletedScope, tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type DuplicateDb = Pick<typeof prisma, "contact" | "lead">;

export async function findDuplicateCandidates(
  context: AuthContext,
  input: {
    entityType: EntityType;
    email?: string;
    phone?: string;
    companyName?: string;
    name?: string;
  },
  db: DuplicateDb = prisma
) {
  const where = buildDuplicateWhere(context, input);

  if (input.entityType === EntityType.CONTACT) {
    return db.contact.findMany({
      where: where as Prisma.ContactWhereInput,
      take: 25,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        companyName: true,
        title: true,
        ownerId: true,
        updatedAt: true
      }
    });
  }

  return db.lead.findMany({
    where: where as Prisma.LeadWhereInput,
    take: 25,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      companyName: true,
      ownerId: true,
      status: true,
      updatedAt: true
    }
  });
}

function buildDuplicateWhere(
  context: AuthContext,
  input: { email?: string; phone?: string; companyName?: string; name?: string }
) {
  const terms: Prisma.ContactWhereInput[] = [];

  if (input.email) {
    terms.push({ email: { equals: input.email, mode: "insensitive" } });
  }

  if (input.phone) {
    terms.push({ phone: { equals: input.phone } });
  }

  if (input.companyName) {
    terms.push({ companyName: { contains: input.companyName, mode: "insensitive" } });
  }

  if (input.name) {
    terms.push({
      OR: [
        { firstName: { contains: input.name, mode: "insensitive" } },
        { lastName: { contains: input.name, mode: "insensitive" } }
      ]
    });
  }

  return {
    // Tenant scoping decision: duplicate search is a read path and starts with tenant and soft-delete scope.
    ...tenantScope(context),
    ...notDeletedScope(),
    OR: terms
  };
}

// ⚠️ SENIOR NOTE: This deliberately returns candidates, not automatic matches. Merge is a separate command.
