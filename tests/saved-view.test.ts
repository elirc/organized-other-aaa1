import { EntityType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/http/errors";
import { createSavedView } from "@/services/savedViewService";
import type { AuthContext } from "@/types/auth";

describe("saved view sharing rules", () => {
  it("rejects shared saved views created by sales reps", async () => {
    // Why this matters: shared views affect other users and can embed expensive filters. This catches bugs
    // where a personal saved filter accidentally becomes tenant-wide configuration.
    const context = {
      userId: "user_rep",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["user_rep"],
      visibleTeamIds: []
    } satisfies AuthContext;

    await expect(
      createSavedView(context, {
        entityType: EntityType.DEAL,
        name: "Rep shared pipeline",
        filters: {
          combinator: "and",
          rules: [{ field: "status", operator: "equals", value: "OPEN" }]
        },
        columns: ["name", "amount", "stageId"],
        isShared: true
      })
    ).rejects.toThrow(AppError);
  });
});
