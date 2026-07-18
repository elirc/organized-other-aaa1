import { describe, expect, it, vi } from "vitest";
import { listSavedViews } from "@/repositories/savedViewRepository";
import type { AuthContext } from "@/types/auth";

describe("saved view repository visibility", () => {
  it("lists only current user's private views plus tenant-shared views", async () => {
    // Why this matters: private views can reveal strategy, filters, and account ownership assumptions.
    // This catches bugs where shared views are treated as global or private views are leaked across users.
    const findMany = vi.fn(async (_args: { where: unknown }) => []);
    const context = {
      userId: "user_owner",
      tenantId: "tenant_acme",
      orgRole: "OWNER",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    await listSavedViews(context, { savedView: { findMany } } as never);

    expect(findMany).toHaveBeenCalledWith({
      where: {
        tenantId: "tenant_acme",
        OR: [{ ownerId: "user_owner" }, { isShared: true }]
      },
      orderBy: { updatedAt: "desc" }
    });
  });
});
