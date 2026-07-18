import { describe, expect, it, vi } from "vitest";
import { pipelineReport } from "@/repositories/reportRepository";
import type { AuthContext } from "@/types/auth";

describe("pipeline report repository", () => {
  it("scopes both stage lookup and deal aggregation by tenant", async () => {
    // Why this matters: reports can leak revenue totals even when individual rows are hidden. This catches
    // aggregate-query regressions where stage or deal grouping drops tenant scope.
    const findMany = vi.fn(async () => [
      {
        id: "stage_demo",
        name: "Demo",
        sortOrder: 2,
        probability: 50
      }
    ]);
    const groupBy = vi.fn(async (_args: { where: unknown }) => [
      {
        stageId: "stage_demo",
        _count: { _all: 2 },
        _sum: { amount: 10000 }
      }
    ]);
    const context = {
      userId: "user_owner",
      tenantId: "tenant_acme",
      orgRole: "OWNER",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    const rows = await pipelineReport(
      context,
      {
        pipelineId: "pipeline_default"
      },
      { pipelineStage: { findMany }, deal: { groupBy } } as never
    );

    expect(findMany).toHaveBeenCalledWith({
      where: { pipelineId: "pipeline_default", tenantId: "tenant_acme" },
      orderBy: { sortOrder: "asc" }
    });
    expect(groupBy).toHaveBeenCalled();
    expect(JSON.stringify(groupBy.mock.calls.at(0)?.[0].where)).toContain('"tenantId":"tenant_acme"');
    expect(rows).toEqual([
      {
        stageId: "stage_demo",
        stageName: "Demo",
        sortOrder: 2,
        openDealCount: 2,
        openDealAmount: "10000.00",
        weightedAmount: "5000.00"
      }
    ]);
  });
});
