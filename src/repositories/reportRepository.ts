/*
 * What this file does:
 * Runs tenant-scoped aggregate queries for CRM reporting.
 * What calls it:
 * `src/services/reportService.ts`.
 * What it calls:
 * Prisma Client, deal where builder, and tenant scope helpers.
 * Junior gotcha:
 * Reports are just reads, but a missing tenant filter leaks high-value customer revenue data.
 */

import { DealStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { buildDealWhere } from "@/repositories/dealRepository";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";
import type { ListQueryInput, PipelineReportRow } from "@/types/domain";

type ReportDb = Pick<typeof prisma, "deal" | "pipelineStage">;

export async function pipelineReport(
  context: AuthContext,
  input: Pick<ListQueryInput, "filters" | "search"> & { pipelineId?: string },
  db: ReportDb = prisma
): Promise<PipelineReportRow[]> {
  const dealWhere = {
    ...buildDealWhere(context, {
      search: input.search,
      filters: input.filters
    }),
    status: DealStatus.OPEN,
    ...(input.pipelineId ? { pipelineId: input.pipelineId } : {})
  };

  const [stages, groupedDeals] = await Promise.all([
    db.pipelineStage.findMany({
      where: {
        ...(input.pipelineId ? { pipelineId: input.pipelineId } : {}),
        // Tenant scoping decision: report stages are tenant-owned configuration.
        ...tenantScope(context)
      },
      orderBy: { sortOrder: "asc" }
    }),
    db.deal.groupBy({
      by: ["stageId"],
      where: dealWhere,
      _count: { _all: true },
      _sum: { amount: true }
    })
  ]);

  const groupedByStage = new Map(groupedDeals.map((row) => [row.stageId, row]));

  // ⚠️ SENIOR NOTE: Aggregation happens in the database and stage enrichment happens in memory. Pulling all
  // matching deals into Node would collapse under a large tenant.
  return stages.map((stage) => {
    const row = groupedByStage.get(stage.id);
    const amount = Number(row?._sum.amount ?? 0);
    const weighted = amount * (stage.probability / 100);

    return {
      stageId: stage.id,
      stageName: stage.name,
      sortOrder: stage.sortOrder,
      openDealCount: row?._count._all ?? 0,
      openDealAmount: amount.toFixed(2),
      weightedAmount: weighted.toFixed(2)
    };
  });
}
