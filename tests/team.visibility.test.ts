import { describe, expect, it } from "vitest";
import { ownerVisibilityScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

describe("team visibility scope", () => {
  it("filters ownerId to the manager's visible owner ids", () => {
    // Why this matters: team hierarchy is authorization data. This catches regressions where sales managers
    // accidentally see the whole tenant instead of their team hierarchy.
    const context = {
      userId: "manager_1",
      tenantId: "tenant_acme",
      orgRole: "SALES_MANAGER",
      platformRole: "USER",
      visibility: "team",
      visibleOwnerIds: ["manager_1", "rep_1", "rep_2"],
      visibleTeamIds: ["team_revenue"]
    } satisfies AuthContext;

    expect(ownerVisibilityScope(context)).toEqual({
      ownerId: { in: ["manager_1", "rep_1", "rep_2"] }
    });
  });
});
