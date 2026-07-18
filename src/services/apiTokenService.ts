/*
 * What this file does:
 * Owns API token issuance, listing, and revocation rules.
 * What calls it:
 * `src/app/api/api-tokens/route.ts` and `src/app/api/api-tokens/[tokenId]/route.ts`.
 * What it calls:
 * Token repository, permission helpers, and audit repository.
 * Junior gotcha:
 * Returning the raw token after creation is fine once; storing or re-listing it later is not.
 */

import { createHash, randomBytes } from "node:crypto";
import { badRequest, notFound } from "@/lib/http/errors";
import { allPermissions, canManageTenant, permissionsForRole, type Permission } from "@/lib/auth/permissions";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as apiTokenRepository from "@/repositories/apiTokenRepository";
import type { AuthContext } from "@/types/auth";

export type CreateApiTokenInput = {
  name: string;
  scopes: Permission[];
  expiresAt?: Date;
};

export async function listApiTokens(context: AuthContext) {
  return apiTokenRepository.listApiTokens(context);
}

export async function createTenantApiToken(context: AuthContext, input: CreateApiTokenInput) {
  if (!canManageTenant(context.orgRole)) {
    throw badRequest("Only tenant admins can issue API tokens");
  }

  if (input.expiresAt && input.expiresAt <= new Date()) {
    throw badRequest("Token expiration must be in the future");
  }

  const allowedScopes = new Set(permissionsForRole(context.orgRole));
  const invalidScopes = input.scopes.filter((scope) => !allowedScopes.has(scope));
  if (invalidScopes.length > 0) {
    throw badRequest(`Token scopes exceed creator role: ${invalidScopes.join(", ")}`);
  }

  const rawToken = randomBytes(24).toString("hex");
  const tokenHash = hashCredential(rawToken);
  const created = await apiTokenRepository.createApiToken(context, {
    name: input.name,
    tokenHash,
    lastFour: rawToken.slice(-4),
    scopes: input.scopes,
    issuedRole: context.orgRole,
    expiresAt: input.expiresAt
  });

  await writeAuditLog(context, {
    action: "api_token.created",
    metadata: { apiTokenId: created.id, scopes: input.scopes, expiresAt: input.expiresAt?.toISOString() }
  });

  return {
    token: rawToken,
    apiToken: {
      id: created.id,
      name: created.name,
      lastFour: created.lastFour,
      scopes: created.scopes,
      issuedRole: created.issuedRole,
      expiresAt: created.expiresAt,
      createdAt: created.createdAt
    }
  };
}

export async function revokeTenantApiToken(context: AuthContext, tokenId: string) {
  const existing = await apiTokenRepository.findApiTokenForTenant(context, tokenId);
  if (!existing) {
    throw notFound("API token not found");
  }

  await apiTokenRepository.revokeApiToken(context, tokenId);
  await writeAuditLog(context, {
    action: "api_token.revoked",
    metadata: { apiTokenId: tokenId, name: existing.name, lastFour: existing.lastFour }
  });

  return { id: tokenId, revoked: true };
}

export function hashCredential(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export const apiTokenPermissionOptions = allPermissions;

// ⚠️ SENIOR NOTE: Token scope validation happens at issuance time and again at request time. Doing only one of
// those checks would make future permission-map changes harder to reason about.
