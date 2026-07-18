/*
 * What this file does:
 * Owns tenant-scoped database access for deals and deal stage writes.
 * What calls it:
 * `src/services/dealService.ts`, `src/services/reportService.ts`, export jobs, and tests.
 * What it calls:
 * Prisma Client, tenant scope helpers, and filter compiler helpers.
 * Junior gotcha:
 * Updating a deal by unique ID alone bypasses tenant and visibility checks.
 */

import { DealStatus, Prisma, RecordShareAccess } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { combineWhere, compileFilterGroup, compileSearch } from "@/lib/filtering/filterCompiler";
import { notDeletedScope, ownerVisibilityScope, recordAccessScope, tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";
import type { ListQueryInput } from "@/types/domain";

type DealDb = Pick<typeof prisma, "deal">;

export async function listDeals(context: AuthContext, query: ListQueryInput, db: DealDb = prisma) {
  const where = buildDealWhere(context, query);

  const [items, total] = await Promise.all([
    db.deal.findMany({
      where,
      orderBy: { [query.sort?.field ?? "createdAt"]: query.sort?.direction ?? "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        owner: { select: { id: true, name: true, email: true } },
        stage: { select: { id: true, name: true, sortOrder: true, probability: true } },
        pipeline: { select: { id: true, name: true } },
        contact: { select: { id: true, firstName: true, lastName: true, companyName: true } }
      }
    }),
    db.deal.count({ where })
  ]);

  // ⚠️ SENIOR NOTE: Deal listing includes stage and pipeline in one call to avoid N+1 queries in the board UI.
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export function buildDealWhere(context: AuthContext, query: Pick<ListQueryInput, "search" | "filters">) {
  return combineWhere(
    // Tenant scoping decision: all deal reads start with tenantId because deals contain revenue and contacts.
    tenantScope(context),
    notDeletedScope(),
    recordAccessScope(context),
    compileSearch("DEAL", query.search),
    compileFilterGroup(query.filters)
  ) as Prisma.DealWhereInput;
}

export async function createDeal(
  context: AuthContext,
  input: Omit<Prisma.DealUncheckedCreateInput, "tenantId">,
  db: DealDb = prisma
) {
  return db.deal.create({
    data: {
      ...input,
      // Tenant scoping decision: tenantId is injected from AuthContext, not accepted from API input.
      tenantId: context.tenantId,
      ownerId: input.ownerId ?? context.userId
    }
  });
}

export async function findDealForUpdate(context: AuthContext, dealId: string, db: DealDb = prisma) {
  return db.deal.findFirst({
    where: {
      id: dealId,
      // Tenant scoping decision: stage transitions must prove the deal is in the active tenant.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    },
    include: {
      stage: true,
      pipeline: { select: { id: true, name: true } }
    }
  });
}

export async function updateDealStage(
  context: AuthContext,
  dealId: string,
  input: { stageId: string; status: DealStatus; wonAt?: Date | null; lostAt?: Date | null },
  db: DealDb = prisma
) {
  return db.deal.updateMany({
    where: {
      id: dealId,
      // Tenant scoping decision: updateMany supports tenantId in the write guard.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    },
    data: input
  });
}

export async function getDealAfterWrite(context: AuthContext, dealId: string, db: DealDb = prisma) {
  return db.deal.findFirst({
    where: {
      id: dealId,
      // Tenant scoping decision: returning the updated row still goes through tenant and visibility filters.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context)
    },
    include: {
      stage: true,
      pipeline: true,
      owner: { select: { id: true, name: true, email: true } }
    }
  });
}

export async function findDealForAccess(context: AuthContext, dealId: string, db: DealDb = prisma) {
  return db.deal.findFirst({
    where: {
      id: dealId,
      // Tenant scoping decision: child workflows need a safe access check before attaching notes/activities.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context)
    }
  });
}

export async function findDealForWrite(context: AuthContext, dealId: string, db: DealDb = prisma) {
  return db.deal.findFirst({
    where: {
      id: dealId,
      // Tenant scoping decision: write access includes ownership plus explicit WRITE shares.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    }
  });
}

export async function findDealApprovalSubject(context: AuthContext, dealId: string, db: DealDb = prisma) {
  return db.deal.findFirst({
    where: {
      id: dealId,
      // Tenant scoping decision: approval policy reads sensitive amount and discount data under write access.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...recordAccessScope(context, RecordShareAccess.WRITE)
    },
    include: {
      lineItems: { select: { discountPercent: true } }
    }
  });
}

export async function softDeleteDeal(context: AuthContext, dealId: string, db: DealDb = prisma) {
  return db.deal.updateMany({
    where: {
      id: dealId,
      // Tenant scoping decision: soft deletes are writes and must preserve owner visibility.
      ...tenantScope(context),
      ...notDeletedScope(),
      ...ownerVisibilityScope(context)
    },
    data: { deletedAt: new Date(), deletedById: context.userId }
  });
}
