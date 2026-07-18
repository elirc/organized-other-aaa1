import { ForecastCategory } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { forecastSummary } from "@/repositories/forecastRepository";
import type { AuthContext } from "@/types/auth";

describe("forecast repository", () => {
  it("aggregates open forecast deals and quotas inside tenant visibility", async () => {
    // Why this matters: forecasts are executive-facing aggregate reads. This catches bugs where omitted deals
    // or another user's pipeline sneak into forecast totals.
    const groupBy = vi.fn(async (_args: { where: unknown }) => [
      {
        forecastCategory: ForecastCategory.COMMIT,
        _count: { _all: 2 },
        _sum: { amount: 50000 }
      }
    ]);
    const findMany = vi.fn(async () => [{ amount: 100000 }]);
    const context = {
      userId: "user_rep",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["user_rep"],
      visibleTeamIds: []
    } satisfies AuthContext;

    const result = await forecastSummary(
      context,
      { periodStart: new Date("2026-04-01"), periodEnd: new Date("2026-06-30") },
      { deal: { groupBy }, salesQuota: { findMany } } as never
    );

    expect(JSON.stringify(groupBy.mock.calls.at(0)?.[0].where)).toContain('"tenantId":"tenant_acme"');
    expect(JSON.stringify(groupBy.mock.calls.at(0)?.[0].where)).toContain('"ownerId":"user_rep"');
    expect(result.quotaAmount).toBe("100000.00");
    expect(result.categories).toEqual([
      { forecastCategory: ForecastCategory.COMMIT, dealCount: 2, amount: "50000.00" }
    ]);
  });

  it("limits team forecast quotas to visible team ids", async () => {
    // Why this matters: quotas are aggregate planning data. This catches a production leak where a manager's
    // forecast could include another team's target even though deal rows are correctly scoped.
    const groupBy = vi.fn(async (_args: { where: unknown }) => []);
    const findMany = vi.fn(async (_args: { where: unknown }) => []);
    const context = {
      userId: "manager_1",
      tenantId: "tenant_acme",
      orgRole: "SALES_MANAGER",
      platformRole: "USER",
      visibility: "team",
      visibleOwnerIds: ["manager_1", "rep_1"],
      visibleTeamIds: ["team_revenue"]
    } satisfies AuthContext;

    await forecastSummary(
      context,
      { periodStart: new Date("2026-04-01"), periodEnd: new Date("2026-06-30") },
      { deal: { groupBy }, salesQuota: { findMany } } as never
    );

    expect(JSON.stringify(findMany.mock.calls.at(0)?.[0].where)).toContain('"teamId":{"in":["team_revenue"]}');
    expect(JSON.stringify(findMany.mock.calls.at(0)?.[0].where)).not.toContain('"teamId":{"not":null}');
  });
});
