/*
 * What this file does:
 * Runs tenant-scoped forecast and quota aggregate queries.
 * What calls it:
 * `src/services/forecastService.ts`.
 * What it calls:
 * Prisma Client, tenant scope helpers, and filter compiler patterns.
 * Junior gotcha:
 * Forecasts are aggregate reads; missing tenant or owner visibility leaks revenue just like row reads.
 */

import { DealStatus, ForecastCategory } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { combineWhere } from "@/lib/filtering/filterCompiler";
import { notDeletedScope, ownerVisibilityScope, tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type ForecastDb = Pick<typeof prisma, "deal" | "salesQuota">;

export async function forecastSummary(
  context: AuthContext,
  input: { periodStart: Date; periodEnd: Date },
  db: ForecastDb = prisma
) {
  const dealWhere = combineWhere(
    // Tenant scoping decision: forecast aggregate uses the same tenant and owner visibility rules as deal lists.
    tenantScope(context),
    notDeletedScope(),
    ownerVisibilityScope(context),
    {
      status: DealStatus.OPEN,
      forecastCategory: { not: ForecastCategory.OMITTED },
      expectedCloseDate: { gte: input.periodStart, lte: input.periodEnd }
    }
  );

  const quotaWhere = {
    // Tenant scoping decision: quotas are tenant-owned planning records.
    ...tenantScope(context),
    periodStart: { lte: input.periodEnd },
    periodEnd: { gte: input.periodStart },
    ...(context.visibility === "owned" ? { userId: context.userId } : {}),
    ...(context.visibility === "team"
      ? { OR: [{ userId: { in: context.visibleOwnerIds } }, { teamId: { in: context.visibleTeamIds } }] }
      : {})
  };

  const [byCategory, quotas] = await Promise.all([
    db.deal.groupBy({
      by: ["forecastCategory"],
      where: dealWhere,
      _count: { _all: true },
      _sum: { amount: true }
    }),
    db.salesQuota.findMany({ where: quotaWhere })
  ]);

  const quotaAmount = quotas.reduce((sum, quota) => sum + Number(quota.amount), 0);

  // ⚠️ SENIOR NOTE: Amounts are converted at the service/repository boundary so API responses do not expose
  // Prisma Decimal internals.
  return {
    periodStart: input.periodStart.toISOString(),
    periodEnd: input.periodEnd.toISOString(),
    quotaAmount: quotaAmount.toFixed(2),
    categories: byCategory.map((row) => ({
      forecastCategory: row.forecastCategory,
      dealCount: row._count._all,
      amount: Number(row._sum.amount ?? 0).toFixed(2)
    }))
  };
}
