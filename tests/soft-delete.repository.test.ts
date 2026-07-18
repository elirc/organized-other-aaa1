import { describe, expect, it, vi } from "vitest";
import { softDeleteDeal } from "@/repositories/dealRepository";
import type { AuthContext } from "@/types/auth";

describe("soft delete repository guards", () => {
  it("soft deletes deals with tenant, owner, and not-deleted guards", async () => {
    // Why this matters: soft delete is still a write. This catches bugs where a deal can be deleted across
    // tenants or deleted twice without an explicit restore workflow.
    const updateMany = vi.fn(async (_args: { where: unknown; data: unknown }) => ({ count: 1 }));
    const context = {
      userId: "user_rep",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["user_rep"],
      visibleTeamIds: []
    } satisfies AuthContext;

    await softDeleteDeal(context, "deal_123", { deal: { updateMany } } as never);

    const call = updateMany.mock.calls.at(0)?.[0];
    expect(JSON.stringify(call?.where)).toContain('"tenantId":"tenant_acme"');
    expect(JSON.stringify(call?.where)).toContain('"ownerId":"user_rep"');
    expect(JSON.stringify(call?.where)).toContain('"deletedAt":null');
    expect(call?.data).toMatchObject({ deletedById: "user_rep" });
  });
});
