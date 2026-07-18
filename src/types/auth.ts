/*
 * What this file does:
 * Defines the authenticated request context that services and repositories require.
 * What calls it:
 * `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, services, and repositories.
 * What it calls:
 * No runtime code; this is a shared type boundary.
 * Junior gotcha:
 * Treating `tenantId` as optional makes later data access unsafe and hard to review.
 */

import type { OrgRole, PlatformRole } from "@prisma/client";

export type VisibilityScope = "tenant" | "team" | "owned";

export type AuthContext = {
  userId: string;
  tenantId: string;
  orgRole: OrgRole;
  platformRole: PlatformRole;
  authMode?: "session" | "api_token";
  apiTokenId?: string | null;
  tokenPermissions?: string[];
  visibility: VisibilityScope;
  visibleOwnerIds: string[];
  visibleTeamIds: string[];
};

// ⚠️ SENIOR NOTE: AuthContext intentionally contains both user and tenant identity.
// A user can belong to multiple tenants, so userId alone is never enough for CRM data access.
