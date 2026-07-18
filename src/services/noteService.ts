/*
 * What this file does:
 * Owns note creation and parent-record access checks.
 * What calls it:
 * `src/app/api/notes/route.ts`.
 * What it calls:
 * Note repository, entity access service, and audit repository.
 * Junior gotcha:
 * Notes should not be insertable on records the caller cannot read.
 */

import { createNoteSchema } from "@/lib/validation/noteSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { createNote as createNoteRecord } from "@/repositories/noteRepository";
import { assertEntityAccess } from "@/services/entityAccessService";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateNoteInput = z.infer<typeof createNoteSchema>;

export async function createNote(context: AuthContext, input: CreateNoteInput) {
  await assertEntityAccess(context, input.entityType, input.entityId);

  const note = await createNoteRecord(context, {
    entityType: input.entityType,
    entityId: input.entityId,
    body: input.body,
    authorId: context.userId
  });

  await writeAuditLog(context, {
    action: "note.created",
    entityType: input.entityType,
    entityId: input.entityId,
    metadata: { noteId: note.id }
  });

  // ⚠️ SENIOR NOTE: The parent access check happens before writing the note body. Otherwise a malicious
  // caller could attach sensitive text to records they cannot see, creating audit and privacy issues.
  return note;
}
