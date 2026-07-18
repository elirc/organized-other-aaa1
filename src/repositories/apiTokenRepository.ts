/*
 * What this file does:
 * Persists tenant-scoped API tokens for machine-to-machine access.
 * What calls it:
 * `src/services/apiTokenService.ts` and `src/lib/auth/session.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * API tokens are credentials, not regular settings rows, so plaintext secrets must never be stored here.
 */

import type { OrgRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type ApiTokenDb = { apiToken: any };

type CreateApiTokenRow = {
  name: string;
  tokenHash: string;
  lastFour: string;
  scopes: string[];
  issuedRole: OrgRole;
  expiresAt?: Date;
};

export async function createApiToken(
  context: AuthContext,
  input: CreateApiTokenRow,
  db: ApiTokenDb = prisma as unknown as ApiTokenDb
) {
  return db.apiToken.create({
    data: {
      ...input,
      // Tenant scoping decision: tenant and creator identity come from the current authenticated context.
      tenantId: context.tenantId,
      createdById: context.userId
    }
  });
}

export async function listApiTokens(context: AuthContext, db: ApiTokenDb = prisma as unknown as ApiTokenDb) {
  return db.apiToken.findMany({
    where: { ...tenantScope(context), revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      lastFour: true,
      scopes: true,
      issuedRole: true,
      expiresAt: true,
      lastUsedAt: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { id: true, name: true, email: true } }
    }
  });
}

export async function findApiTokenByHash(
  tenantId: string,
  tokenHash: string,
  db: ApiTokenDb = prisma as unknown as ApiTokenDb
) {
  return db.apiToken.findFirst({
    where: {
      tokenHash,
      // Tenant scoping decision: x-tenant-id still participates in token auth so integrations cannot reuse one
      // token hash across tenants accidentally.
      tenantId,
      revokedAt: null
    }
  });
}

export async function touchApiTokenLastUsed(
  tenantId: string,
  tokenId: string,
  db: ApiTokenDb = prisma as unknown as ApiTokenDb
) {
  return db.apiToken.updateMany({
    where: { id: tokenId, tenantId, revokedAt: null },
    data: { lastUsedAt: new Date() }
  });
}

export async function revokeApiToken(
  context: AuthContext,
  tokenId: string,
  db: ApiTokenDb = prisma as unknown as ApiTokenDb
) {
  return db.apiToken.updateMany({
    where: { id: tokenId, ...tenantScope(context), revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

export async function findApiTokenForTenant(
  context: AuthContext,
  tokenId: string,
  db: ApiTokenDb = prisma as unknown as ApiTokenDb
) {
  return db.apiToken.findFirst({
    where: { id: tokenId, ...tenantScope(context), revokedAt: null }
  });
}

export function tokenRoleVisibility(role: OrgRole) {
  return role;
}

// ⚠️ SENIOR NOTE: Token rows expose metadata for admins, but never the plaintext secret that clients present.
