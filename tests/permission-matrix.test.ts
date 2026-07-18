import { describe, expect, it } from "vitest";
import { permissionsForRole, type Permission } from "@/lib/auth/permissions";

describe("permission matrix", () => {
  it.each([
    ["OWNER", ["webhook:manage", "record:merge", "approval:decide"]],
    ["ADMIN", ["webhook:manage", "record:merge", "approval:decide"]],
    ["SALES_MANAGER", ["record:merge", "approval:decide"]],
    ["SALES_REP", ["approval:request", "record:share"]],
    ["READ_ONLY", ["lead:read", "deal:read", "report:read"]]
  ] as const)("documents allowed capabilities for %s", (role, expectedPermissions) => {
    // Why this matters: permission maps grow over time. Table tests make role drift visible during review
    // instead of discovering it after a new endpoint ships.
    expect(permissionsForRole(role)).toEqual(expect.arrayContaining([...expectedPermissions]));
  });

  it("keeps read-only users away from every mutation-style permission", () => {
    // Why this matters: enterprise read-only roles often get new read surfaces, but should never inherit
    // operational commands such as exports, merges, approvals, or webhook setup.
    const readOnlyPermissions = permissionsForRole("READ_ONLY");
    const forbiddenMutations: Permission[] = [
      "lead:create",
      "deal:update",
      "record:merge",
      "approval:decide",
      "webhook:manage",
      "import:create"
    ];

    for (const permission of forbiddenMutations) {
      expect(readOnlyPermissions).not.toContain(permission);
    }
  });
});
