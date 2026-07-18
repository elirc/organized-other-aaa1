import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/http/errors";
import { resolveAssignableOwner } from "@/services/ownershipService";
import type { AuthContext } from "@/types/auth";

describe("record ownership rules", () => {
  it("defaults new records to the current user when no owner is requested", async () => {
    // Why this matters: records should have an accountable owner even when the client omits ownerId.
    // This catches bugs where ownership is left nullable or trusted from client defaults.
    const context = {
      userId: "user_rep",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["user_rep"],
      visibleTeamIds: []
    } satisfies AuthContext;

    await expect(resolveAssignableOwner(context)).resolves.toBe("user_rep");
  });

  it("rejects sales reps assigning records to another user", async () => {
    // Why this matters: assignment controls what sales reps can later see and edit. This catches production
    // bugs where a rep can hand themselves visibility over someone else's book of business.
    const context = {
      userId: "user_rep",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["user_rep"],
      visibleTeamIds: []
    } satisfies AuthContext;

    await expect(resolveAssignableOwner(context, "user_other")).rejects.toThrow(AppError);
  });
});
