/*
 * What this file does:
 * Persists and queries the tenant-scoped search read model.
 * What calls it:
 * `src/services/searchIndexService.ts` and search-focused tests/routes.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Search documents are copies of source records, so writes must be kept deliberately in sync.
 */

import { EntityType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type SearchDb = { searchDocument: any };

export async function upsertSearchDocument(
  tenantId: string,
  input: {
    entityType: EntityType;
    entityId: string;
    ownerId?: string;
    title: string;
    subtitle?: string;
    body?: string;
    status?: string;
    searchableText: string;
    deletedAt?: Date;
  },
  db: SearchDb = prisma as unknown as SearchDb
) {
  if (!db.searchDocument) {
    return null;
  }

  return db.searchDocument.upsert({
    where: {
      tenantId_entityType_entityId: {
        tenantId,
        entityType: input.entityType,
        entityId: input.entityId
      }
    },
    update: {
      ownerId: input.ownerId,
      title: input.title,
      subtitle: input.subtitle,
      body: input.body,
      status: input.status,
      searchableText: input.searchableText,
      deletedAt: input.deletedAt ?? null
    },
    create: {
      ...input,
      // Tenant scoping decision: read-model rows are partitioned by the same tenant as the source entity.
      tenantId
    }
  });
}

export async function markSearchDocumentDeleted(
  tenantId: string,
  entityType: EntityType,
  entityId: string,
  db: SearchDb = prisma as unknown as SearchDb
) {
  if (!db.searchDocument) {
    return { count: 0 };
  }

  return db.searchDocument.updateMany({
    where: {
      tenantId,
      entityType,
      entityId
    },
    data: { deletedAt: new Date() }
  });
}

export async function searchDocuments(
  context: AuthContext,
  input: { query: string; entityType?: EntityType; limit: number },
  db: SearchDb = prisma as unknown as SearchDb
) {
  if (!db.searchDocument) {
    return [];
  }

  return db.searchDocument.findMany({
    where: {
      ...tenantScope(context),
      deletedAt: null,
      ...(input.entityType ? { entityType: input.entityType } : {}),
      searchableText: { contains: input.query, mode: "insensitive" }
    },
    orderBy: { updatedAt: "desc" },
    take: input.limit
  });
}

// ⚠️ SENIOR NOTE: SearchDocument never decides final authorization. Services must re-check the source entity
// before returning a result because shared-record visibility may not match simple owner-based heuristics.
