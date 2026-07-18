/*
 * What this file does:
 * Performs tenant-scoped contact merge data movement and merge audit persistence.
 * What calls it:
 * `src/services/duplicateService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Merging is not just deleting one row; child records and custom fields must move consistently.
 */

import { EntityType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { notDeletedScope, tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type RecordMergeDb = Pick<
  typeof prisma,
  | "contact"
  | "deal"
  | "activity"
  | "note"
  | "leadConversion"
  | "customFieldValue"
  | "recordShare"
  | "recordMerge"
>;

type ContactField = "email" | "phone" | "companyName" | "title";

export async function mergeContacts(
  context: AuthContext,
  input: {
    sourceEntityId: string;
    targetEntityId: string;
    preferSourceFields: ContactField[];
  },
  db: RecordMergeDb = prisma
) {
  const [source, target] = await Promise.all([
    db.contact.findFirst({
      where: { id: input.sourceEntityId, ...tenantScope(context), ...notDeletedScope() }
    }),
    db.contact.findFirst({
      where: { id: input.targetEntityId, ...tenantScope(context), ...notDeletedScope() }
    })
  ]);

  if (!source || !target) {
    return null;
  }

  const projectedTargetValues: Partial<Record<ContactField, string>> = {};
  const targetUpdates: Prisma.ContactUncheckedUpdateInput = {};
  for (const field of input.preferSourceFields) {
    if (source[field]) {
      targetUpdates[field] = source[field];
      projectedTargetValues[field] = source[field];
    }
  }

  if (Object.keys(targetUpdates).length > 0) {
    await db.contact.updateMany({
      where: {
        id: target.id,
        // Tenant scoping decision: even inside merge, target updates keep tenant and not-deleted guards.
        ...tenantScope(context),
        ...notDeletedScope()
      },
      data: targetUpdates
    });
  }

  const mergedTarget = { ...target, ...projectedTargetValues };

  const [deals, activities, notes, conversions, shares] = await Promise.all([
    db.deal.updateMany({
      where: { contactId: source.id, ...tenantScope(context) },
      data: { contactId: target.id }
    }),
    db.activity.updateMany({
      where: { entityType: EntityType.CONTACT, entityId: source.id, ...tenantScope(context) },
      data: { entityId: target.id }
    }),
    db.note.updateMany({
      where: { entityType: EntityType.CONTACT, entityId: source.id, ...tenantScope(context) },
      data: { entityId: target.id }
    }),
    db.leadConversion.updateMany({
      where: { contactId: source.id, ...tenantScope(context) },
      data: { contactId: target.id }
    }),
    db.recordShare.updateMany({
      where: { entityType: EntityType.CONTACT, contactId: source.id, ...tenantScope(context) },
      data: { contactId: target.id }
    })
  ]);

  await moveCustomFieldValues(context, source.id, target.id, db);

  await db.contact.updateMany({
    where: {
      id: source.id,
      // Tenant scoping decision: merged source is soft-deleted, not hard-deleted, so audit history remains useful.
      ...tenantScope(context),
      ...notDeletedScope()
    },
    data: { deletedAt: new Date(), deletedById: context.userId }
  });

  const merge = await db.recordMerge.create({
    data: {
      tenantId: context.tenantId,
      entityType: EntityType.CONTACT,
      sourceEntityId: source.id,
      targetEntityId: target.id,
      mergedById: context.userId,
      strategy: {
        preferSourceFields: input.preferSourceFields,
        moved: {
          deals: deals.count,
          activities: activities.count,
          notes: notes.count,
          conversions: conversions.count,
          shares: shares.count
        }
      }
    }
  });

  // ⚠️ SENIOR NOTE: Merge result reports moved child counts because silent merges are painful to review later.
  return {
    merge,
    source,
    target: mergedTarget,
    moved: {
      deals: deals.count,
      activities: activities.count,
      notes: notes.count,
      conversions: conversions.count,
      shares: shares.count
    }
  };
}

async function moveCustomFieldValues(
  context: AuthContext,
  sourceContactId: string,
  targetContactId: string,
  db: Pick<typeof prisma, "customFieldValue">
) {
  const [sourceValues, targetValues] = await Promise.all([
    db.customFieldValue.findMany({
      where: { ...tenantScope(context), entityType: EntityType.CONTACT, entityId: sourceContactId }
    }),
    db.customFieldValue.findMany({
      where: { ...tenantScope(context), entityType: EntityType.CONTACT, entityId: targetContactId },
      select: { definitionId: true }
    })
  ]);

  const targetDefinitionIds = new Set(targetValues.map((value) => value.definitionId));
  const valuesToMove = sourceValues.filter((value) => !targetDefinitionIds.has(value.definitionId));

  if (valuesToMove.length > 0) {
    await db.customFieldValue.createMany({
      data: valuesToMove.map((value) => ({
        tenantId: context.tenantId,
        definitionId: value.definitionId,
        entityType: EntityType.CONTACT,
        entityId: targetContactId,
        value: value.value as Prisma.InputJsonValue
      })),
      skipDuplicates: true
    });
  }

  await db.customFieldValue.deleteMany({
    where: { ...tenantScope(context), entityType: EntityType.CONTACT, entityId: sourceContactId }
  });
}
