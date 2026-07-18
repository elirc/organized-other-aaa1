/*
 * What this file does:
 * Owns tenant-scoped database access for custom field definitions and values.
 * What calls it:
 * Future custom-field APIs and services that enrich CRM records.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Custom fields are flexible, but their definitions are tenant configuration and must be tenant-scoped.
 */

import { EntityType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { notDeletedScope, tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type CustomFieldDb = Pick<typeof prisma, "customFieldDefinition" | "customFieldValue">;

export async function listCustomFieldDefinitions(
  context: AuthContext,
  entityType: EntityType,
  db: CustomFieldDb = prisma
) {
  return db.customFieldDefinition.findMany({
    where: {
      entityType,
      // Tenant scoping decision: each tenant defines its own CRM fields and labels.
      ...tenantScope(context),
      ...notDeletedScope()
    },
    orderBy: { createdAt: "asc" }
  });
}

export async function createCustomFieldDefinition(
  context: AuthContext,
  input: Omit<Prisma.CustomFieldDefinitionUncheckedCreateInput, "tenantId">,
  db: CustomFieldDb = prisma
) {
  return db.customFieldDefinition.create({
    data: {
      ...input,
      // Tenant scoping decision: custom field configuration belongs to exactly one tenant.
      tenantId: context.tenantId
    }
  });
}

export async function findCustomFieldDefinition(
  context: AuthContext,
  definitionId: string,
  db: CustomFieldDb = prisma
) {
  return db.customFieldDefinition.findFirst({
    where: {
      id: definitionId,
      // Tenant scoping decision: custom field values can only use definitions from the active tenant.
      ...tenantScope(context),
      ...notDeletedScope()
    }
  });
}

export async function upsertCustomFieldValue(
  context: AuthContext,
  input: Omit<Prisma.CustomFieldValueUncheckedCreateInput, "tenantId">,
  db: CustomFieldDb = prisma
) {
  return db.customFieldValue.upsert({
    where: {
      tenantId_entityType_entityId_definitionId: {
        // Tenant scoping decision: the compound unique key prevents cross-tenant custom value collisions.
        tenantId: context.tenantId,
        entityType: input.entityType,
        entityId: input.entityId,
        definitionId: input.definitionId
      }
    },
    create: { ...input, tenantId: context.tenantId },
    update: { value: input.value }
  });
}

// ⚠️ SENIOR NOTE: Because `CustomFieldValue.entityId` is polymorphic, callers must verify the target record
// exists in this tenant before writing a value.
