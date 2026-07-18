import { describe, expect, it, vi } from "vitest";
import { recalculateDealAmount } from "@/repositories/dealLineItemRepository";
import { calculateLineTotal } from "@/services/dealLineItemService";
import type { AuthContext } from "@/types/auth";

describe("deal line items", () => {
  it("calculates line totals with discount before updating deal amount", () => {
    // Why this matters: approval and forecast workflows depend on deal amount. This catches math regressions
    // where discount handling inflates or understates revenue.
    expect(calculateLineTotal(3, 100, 10)).toBe(270);
  });

  it("recalculates parent deal amount from tenant-scoped database totals", async () => {
    // Why this matters: parent totals must be derived from stored line items, not client-submitted sums.
    // This catches tampering bugs where a request can choose its own deal amount.
    const aggregate = vi.fn(async (_args: { where: unknown; _sum: unknown }) => ({
      _sum: { lineTotal: 1250 }
    }));
    const updateMany = vi.fn(async (_args: { where: unknown; data: unknown }) => ({ count: 1 }));
    const context = {
      userId: "rep_1",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["rep_1"],
      visibleTeamIds: []
    } satisfies AuthContext;

    const total = await recalculateDealAmount(context, "deal_1", {
      dealLineItem: { aggregate },
      deal: { updateMany }
    } as never);

    expect(String(total)).toBe("1250");
    expect(JSON.stringify(aggregate.mock.calls.at(0)?.[0].where)).toContain('"tenantId":"tenant_acme"');
    expect(JSON.stringify(updateMany.mock.calls.at(0)?.[0].where)).toContain('"id":"deal_1"');
    expect(updateMany.mock.calls.at(0)?.[0].data).toMatchObject({ amount: 1250 });
  });
});
