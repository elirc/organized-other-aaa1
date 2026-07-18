import { describe, expect, it } from "vitest";
import { assertPermission } from "@/lib/auth/permissions";
import type { AuthContext } from "@/types/auth";

describe("api token permission narrowing", () => {
  const tokenContext: AuthContext = {
    userId: "user_owner",
    tenantId: "tenant_acme",
    orgRole: "OWNER",
    platformRole: "USER",
    authMode: "api_token",
    apiTokenId: "token_1",
    tokenPermissions: ["lead:read", "search:read"],
    visibility: "tenant",
    visibleOwnerIds: [],
    visibleTeamIds: []
  };

  it("allows a permission when both role and token scope permit it", () => {
    // Why this matters: machine credentials are easy to over-scope. This catches the bug class where token
    // permissions are checked at issuance time but forgotten at request time.
    expect(() => assertPermission(tokenContext, "lead:read")).not.toThrow();
  });

  it("rejects a permission when the creator role allows it but the token scope does not", () => {
    // Why this matters: owner/admin tokens should still be narrowable. Without this, integrations inherit far
    // more power than intended and become hard to review safely.
    expect(() => assertPermission(tokenContext, "deal:delete")).toThrow("Missing permission: deal:delete");
  });
});
