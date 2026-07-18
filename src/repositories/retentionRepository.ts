/*
 * What this file does:
 * Persists retention holds and finds purge candidates for soft-deleted CRM entities.
 * What calls it:
 * `src/services/retentionService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Purging soft-deleted data is not just one deleteMany call; polymorphic children and legal holds complicate it fast.
 */

import { EntityType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type RetentionDb = {
  retentionHold: any;
  deal: any;
  contact: any;
  lead: any;
  activity: any;
  note: any;
  customFieldValue: any;
  searchDocument: any;
};

export async function listRetentionHolds(context: AuthContext, db: RetentionDb = prisma as unknown as RetentionDb) {
  return db.retentionHold.findMany({
    where: tenantScope(context),
    orderBy: { createdAt: "desc" }
  });
}

export async function createRetentionHold(
  context: AuthContext,
  input: { entityType: EntityType; entityId: string; reason: string; expiresAt?: Date },
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  return db.retentionHold.upsert({
    where: {
      tenantId_entityType_entityId: {
        tenantId: context.tenantId,
        entityType: input.entityType,
        entityId: input.entityId
      }
    },
    update: {
      reason: input.reason,
      expiresAt: input.expiresAt ?? null
    },
    create: {
      ...input,
      // Tenant scoping decision: legal/retention holds belong to the active tenant and actor.
      tenantId: context.tenantId,
      createdById: context.userId
    }
  });
}

export async function listActiveRetentionHolds(
  tenantId: string,
  entityType: EntityType,
  asOf = new Date(),
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  return db.retentionHold.findMany({
    where: {
      tenantId,
      entityType,
      OR: [{ expiresAt: null }, { expiresAt: { gt: asOf } }]
    },
    select: { entityId: true }
  });
}

export async function listPurgeableDeals(
  tenantId: string,
  cutoff: Date,
  heldIds: string[],
  limit: number,
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  return db.deal.findMany({
    where: {
      tenantId,
      deletedAt: { lte: cutoff },
      ...(heldIds.length > 0 ? { id: { notIn: heldIds } } : {}),
      conversions: { none: {} }
    },
    orderBy: { deletedAt: "asc" },
    take: limit,
    select: { id: true }
  });
}

export async function listPurgeableContacts(
  tenantId: string,
  cutoff: Date,
  heldIds: string[],
  limit: number,
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  return db.contact.findMany({
    where: {
      tenantId,
      deletedAt: { lte: cutoff },
      ...(heldIds.length > 0 ? { id: { notIn: heldIds } } : {}),
      conversions: { none: {} },
      deals: { none: {} }
    },
    orderBy: { deletedAt: "asc" },
    take: limit,
    select: { id: true }
  });
}

export async function listPurgeableLeads(
  tenantId: string,
  cutoff: Date,
  heldIds: string[],
  limit: number,
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  return db.lead.findMany({
    where: {
      tenantId,
      deletedAt: { lte: cutoff },
      ...(heldIds.length > 0 ? { id: { notIn: heldIds } } : {}),
      conversion: null,
      contacts: { none: {} },
      deals: { none: {} }
    },
    orderBy: { deletedAt: "asc" },
    take: limit,
    select: { id: true }
  });
}

export async function purgeEntityArtifacts(
  tenantId: string,
  entityType: EntityType,
  entityIds: string[],
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  if (entityIds.length === 0) {
    return;
  }

  await Promise.all([
    db.activity.deleteMany({
      where: { tenantId, entityType, entityId: { in: entityIds } }
    }),
    db.note.deleteMany({
      where: { tenantId, entityType, entityId: { in: entityIds } }
    }),
    db.customFieldValue.deleteMany({
      where: { tenantId, entityType, entityId: { in: entityIds } }
    }),
    db.searchDocument.deleteMany({
      where: { tenantId, entityType, entityId: { in: entityIds } }
    })
  ]);
}

export async function purgeDeals(
  tenantId: string,
  dealIds: string[],
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  if (dealIds.length === 0) {
    return 0;
  }

  const result = await db.deal.deleteMany({
    where: { tenantId, id: { in: dealIds } }
  });

  return result.count;
}

export async function purgeContacts(
  tenantId: string,
  contactIds: string[],
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  if (contactIds.length === 0) {
    return 0;
  }

  const result = await db.contact.deleteMany({
    where: { tenantId, id: { in: contactIds } }
  });

  return result.count;
}

export async function purgeLeads(
  tenantId: string,
  leadIds: string[],
  db: RetentionDb = prisma as unknown as RetentionDb
) {
  if (leadIds.length === 0) {
    return 0;
  }

  const result = await db.lead.deleteMany({
    where: { tenantId, id: { in: leadIds } }
  });

  return result.count;
}

// ⚠️ SENIOR NOTE: Candidate queries stay conservative. Skipping a purge candidate is safer than force-deleting a
// record whose history is still referenced by revenue, conversion, or compliance workflows.
