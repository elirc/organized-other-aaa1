/*
 * What this file does:
 * Centralizes CRM permissions, role capabilities, and visibility scope decisions.
 * What calls it:
 * `src/lib/middleware/withAuth.ts`, services, and tests.
 * What it calls:
 * `src/lib/http/errors.ts`.
 * Junior gotcha:
 * Scattering role checks in React or route files makes permission changes impossible to audit.
 */

import type { OrgRole } from "@prisma/client";
import type { AuthContext, VisibilityScope } from "@/types/auth";
import { forbidden } from "@/lib/http/errors";

export type Permission =
  | "lead:read"
  | "lead:create"
  | "lead:update"
  | "lead:convert"
  | "lead:delete"
  | "contact:read"
  | "contact:create"
  | "deal:read"
  | "deal:create"
  | "deal:update"
  | "deal:delete"
  | "deal:transition"
  | "record:share"
  | "record:merge"
  | "product:manage"
  | "approval:request"
  | "approval:decide"
  | "webhook:manage"
  | "activity:manage"
  | "note:manage"
  | "customField:manage"
  | "savedView:manage"
  | "report:read"
  | "forecast:read"
  | "export:create"
  | "import:create"
  | "team:manage"
  | "apiToken:manage"
  | "workflowRule:manage"
  | "notification:read"
  | "search:read"
  | "ops:read"
  | "ops:retry"
  | "audit:read"
  | "featureFlag:manage"
  | "retention:manage";

export const allPermissions = [
  "lead:read",
  "lead:create",
  "lead:update",
  "lead:convert",
  "lead:delete",
  "contact:read",
  "contact:create",
  "deal:read",
  "deal:create",
  "deal:update",
  "deal:delete",
  "deal:transition",
  "record:share",
  "record:merge",
  "product:manage",
  "approval:request",
  "approval:decide",
  "webhook:manage",
  "activity:manage",
  "note:manage",
  "customField:manage",
  "savedView:manage",
  "report:read",
  "forecast:read",
  "export:create",
  "import:create",
  "team:manage",
  "apiToken:manage",
  "workflowRule:manage",
  "notification:read",
  "search:read",
  "ops:read",
  "ops:retry",
  "audit:read",
  "featureFlag:manage",
  "retention:manage"
] as const satisfies readonly Permission[];

const rolePermissions: Record<OrgRole, Permission[]> = {
  OWNER: [...allPermissions],
  ADMIN: [...allPermissions],
  SALES_MANAGER: [
    "lead:read",
    "lead:create",
    "lead:update",
    "lead:convert",
    "contact:read",
    "contact:create",
    "deal:read",
    "deal:create",
    "deal:update",
    "deal:transition",
    "record:share",
    "record:merge",
    "product:manage",
    "approval:request",
    "approval:decide",
    "activity:manage",
    "note:manage",
    "savedView:manage",
    "report:read",
    "forecast:read",
    "export:create",
    "import:create",
    "workflowRule:manage",
    "notification:read",
    "search:read"
  ],
  SALES_REP: [
    "lead:read",
    "lead:create",
    "lead:update",
    "lead:convert",
    "contact:read",
    "contact:create",
    "deal:read",
    "deal:create",
    "deal:update",
    "deal:transition",
    "record:share",
    "approval:request",
    "activity:manage",
    "note:manage",
    "savedView:manage",
    "report:read",
    "forecast:read",
    "notification:read",
    "search:read"
  ],
  READ_ONLY: ["lead:read", "contact:read", "deal:read", "report:read", "forecast:read", "notification:read", "search:read"]
};

export function assertPermission(context: AuthContext, permission: Permission) {
  const allowedByRole = rolePermissions[context.orgRole].includes(permission);
  const allowedByToken =
    context.authMode !== "api_token" || !context.tokenPermissions || context.tokenPermissions.includes(permission);

  // ⚠️ SENIOR NOTE: API tokens narrow the creator's role permissions; they never widen them. This keeps machine
  // credentials reviewable instead of becoming a second hidden authorization system.
  if (!allowedByRole || !allowedByToken) {
    throw forbidden(`Missing permission: ${permission}`);
  }
}

export function visibilityForRole(role: OrgRole): VisibilityScope {
  if (role === "SALES_REP") {
    return "owned";
  }

  if (role === "SALES_MANAGER") {
    return "team";
  }

  return "tenant";
}

export function canManageTenant(role: OrgRole) {
  return role === "OWNER" || role === "ADMIN";
}

export function permissionsForRole(role: OrgRole) {
  return rolePermissions[role];
}
