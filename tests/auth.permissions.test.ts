import { describe, expect, it } from "vitest";
import type { NextRequest } from "next/server";
import { AppError } from "@/lib/http/errors";
import { assertPermission, visibilityForRole } from "@/lib/auth/permissions";
import { withAuth } from "@/lib/middleware/withAuth";
import type { AuthContext } from "@/types/auth";

describe("auth permission enforcement", () => {
  it("rejects a read-only user calling an export-protected endpoint", async () => {
    // Why this matters: export endpoints can exfiltrate large tenant datasets, so a role mismatch must fail
    // before the handler runs. This catches production bugs where routes rely on UI-only button hiding.
    const readOnlyContext = {
      userId: "user_readonly",
      tenantId: "tenant_acme",
      orgRole: "READ_ONLY",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    let handlerCalled = false;
    const response = await withAuth(
      new Request("http://localhost/api/exports/deals") as NextRequest,
      "export:create",
      async () => {
        handlerCalled = true;
        return Response.json({ ok: true });
      },
      async () => readOnlyContext
    );

    expect(response.status).toBe(403);
    expect(handlerCalled).toBe(false);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "FORBIDDEN" }
    });
  });

  it("keeps sales reps in owned-record visibility", () => {
    // Why this matters: a sales rep should not inherit tenant-wide visibility just because they can create
    // records. This catches regressions where role-to-scope mapping gets loosened during RBAC changes.
    expect(visibilityForRole("SALES_REP")).toBe("owned");
    expect(visibilityForRole("SALES_MANAGER")).toBe("team");
  });

  it("rejects read-only users from mutating deals at the central permission helper", () => {
    // Why this matters: route tests prove one endpoint, but the helper test protects every current and future
    // endpoint using `assertPermission()`. This catches permission-map regressions before routes are added.
    const readOnlyContext = {
      userId: "user_readonly",
      tenantId: "tenant_acme",
      orgRole: "READ_ONLY",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    expect(() => assertPermission(readOnlyContext, "deal:update")).toThrow(AppError);
  });

  it("rejects sales reps from deciding approval requests", () => {
    // Why this matters: reps can request approval but should not approve their own discount or large-deal
    // exceptions. This catches permission-map regressions on the approval workflow.
    const repContext = {
      userId: "user_rep",
      tenantId: "tenant_acme",
      orgRole: "SALES_REP",
      platformRole: "USER",
      visibility: "owned",
      visibleOwnerIds: ["user_rep"],
      visibleTeamIds: []
    } satisfies AuthContext;

    expect(() => assertPermission(repContext, "approval:decide")).toThrow(AppError);
  });
});
