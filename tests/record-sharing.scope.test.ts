import { EntityType, RecordShareAccess } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { recordAccessScope } from "@/lib/tenant/scope";
import { createRecordShareSchema } from "@/lib/validation/recordShareSchemas";
import type { AuthContext } from "@/types/auth";

describe("record-level sharing", () => {
  it("expands owned visibility with active user and team shares", () => {
    // Why this matters: explicit record shares should expand access without turning a rep tenant-wide.
    // This catches data leaks where sharing is implemented as a UI-only exception instead of repository scope.
    const context = {
      userId: "rep_1",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["rep_1"],
      visibleTeamIds: ["team_revenue"]
    } satisfies AuthContext;

    const where = recordAccessScope(context, RecordShareAccess.READ);

    expect(JSON.stringify(where)).toContain('"ownerId":"rep_1"');
    expect(JSON.stringify(where)).toContain('"recordShares"');
    expect(JSON.stringify(where)).toContain('"sharedWithUserId":"rep_1"');
    expect(JSON.stringify(where)).toContain('"sharedWithTeamId":{"in":["team_revenue"]}');
  });

  it("rejects share payloads that target both a user and a team", () => {
    // Why this matters: polymorphic share recipients must be unambiguous or later authorization checks
    // become hard to reason about and easy to bypass.
    expect(() =>
      createRecordShareSchema.parse({
        entityType: EntityType.DEAL,
        entityId: "deal_1",
        sharedWithUserId: "rep_2",
        sharedWithTeamId: "team_revenue"
      })
    ).toThrow();
  });
});
