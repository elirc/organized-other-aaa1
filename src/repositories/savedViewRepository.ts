/*
 * What this file does:
 * Owns tenant-scoped persistence for saved filters/views.
 * What calls it:
 * `src/services/savedViewService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Shared views are shared within a tenant, not globally.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type SavedViewDb = Pick<typeof prisma, "savedView">;

export async function listSavedViews(context: AuthContext, db: SavedViewDb = prisma) {
  return db.savedView.findMany({
    where: {
      // Tenant scoping decision: shared saved views are tenant-local collaboration artifacts.
      ...tenantScope(context),
      OR: [{ ownerId: context.userId }, { isShared: true }]
    },
    orderBy: { updatedAt: "desc" }
  });
}

export async function createSavedView(
  context: AuthContext,
  input: Omit<Prisma.SavedViewUncheckedCreateInput, "tenantId" | "ownerId">,
  db: SavedViewDb = prisma
) {
  return db.savedView.create({
    data: {
      ...input,
      // Tenant scoping decision: view ownership is derived from the active session and tenant context.
      tenantId: context.tenantId,
      ownerId: context.userId
    }
  });
}

// ⚠️ SENIOR NOTE: Persisted filters become future queries. Services validate filter shape before this repository
// stores them, so stale or malicious views do not break list/report pages.
