import { EntityType } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { listDeals } from "@/repositories/dealRepository";
import { listLeads } from "@/repositories/leadRepository";
import type { AuthContext } from "@/types/auth";

describe("tenant isolation in repositories", () => {
  it("adds tenantId to lead list queries even when filters are present", async () => {
    // Why this matters: list endpoints are the easiest place to accidentally leak another tenant's records.
    // This catches repository regressions where a new filter path overwrites the tenant guard.
    const findMany = vi.fn(async (_args: { where: unknown }) => []);
    const count = vi.fn(async (_args: { where: unknown }) => 0);
    const context = {
      userId: "user_owner",
      tenantId: "tenant_acme",
      orgRole: "OWNER",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    await listLeads(
      context,
      {
        entityType: EntityType.LEAD,
        page: 1,
        pageSize: 25,
        filters: {
          combinator: "and",
          rules: [{ field: "status", operator: "equals", value: "WORKING" }]
        }
      },
      { lead: { findMany, count } } as never
    );

    expect(findMany).toHaveBeenCalled();
    const firstCall = findMany.mock.calls.at(0);
    const where = firstCall?.[0].where;
    expect(JSON.stringify(where)).toContain('"tenantId":"tenant_acme"');
    expect(JSON.stringify(where)).toContain('"status":"WORKING"');
  });

  it("adds owner visibility to sales rep deal list queries", async () => {
    // Why this matters: tenant scoping is not enough for owned-visibility roles. This catches bugs where
    // sales reps can list every deal in their tenant instead of only their assigned deals.
    const findMany = vi.fn(async (_args: { where: unknown }) => []);
    const count = vi.fn(async (_args: { where: unknown }) => 0);
    const context = {
      userId: "user_rep",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["user_rep"],
      visibleTeamIds: []
    } satisfies AuthContext;

    await listDeals(
      context,
      {
        entityType: EntityType.DEAL,
        page: 1,
        pageSize: 25,
        search: "renewal"
      },
      { deal: { findMany, count } } as never
    );

    expect(findMany).toHaveBeenCalled();
    const where = findMany.mock.calls.at(0)?.[0].where;
    expect(JSON.stringify(where)).toContain('"tenantId":"tenant_acme"');
    expect(JSON.stringify(where)).toContain('"ownerId":"user_rep"');
    expect(JSON.stringify(where)).toContain('"contains":"renewal"');
  });
});
