/*
 * What this file does:
 * Owns tenant-scoped database access for CRM notes.
 * What calls it:
 * `src/services/noteService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Notes can contain sensitive customer context; treating them as simple comments weakens access control.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type NoteDb = Pick<typeof prisma, "note">;

export async function createNote(
  context: AuthContext,
  input: Omit<Prisma.NoteUncheckedCreateInput, "tenantId">,
  db: NoteDb = prisma
) {
  return db.note.create({
    data: {
      ...input,
      // Tenant scoping decision: note tenantId is injected only after service-level parent validation.
      tenantId: context.tenantId,
      authorId: context.userId
    }
  });
}

export async function listNotesForEntity(
  context: AuthContext,
  input: Pick<Prisma.NoteWhereInput, "entityType" | "entityId">,
  db: NoteDb = prisma
) {
  return db.note.findMany({
    where: {
      ...input,
      // Tenant scoping decision: note reads must include tenantId because entityId is polymorphic.
      ...tenantScope(context)
    },
    orderBy: { createdAt: "desc" },
    include: { author: { select: { id: true, name: true, email: true } } }
  });
}

// ⚠️ SENIOR NOTE: A future edit/delete endpoint should use updateMany/deleteMany with tenantId in the where
// clause, not update({ where: { id } }).
