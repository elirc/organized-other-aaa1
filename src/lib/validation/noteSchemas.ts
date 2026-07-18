/*
 * What this file does:
 * Defines input schemas for notes attached to CRM records.
 * What calls it:
 * `src/app/api/notes/route.ts` and `src/services/noteService.ts`.
 * What it calls:
 * Zod and Prisma enums.
 * Junior gotcha:
 * Notes look harmless, but cross-tenant note creation can expose private customer context.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";

export const createNoteSchema = z.object({
  entityType: z.nativeEnum(EntityType),
  entityId: z.string(),
  body: z.string().min(1).max(5000)
});

// ⚠️ SENIOR NOTE: Notes are write-only through this endpoint. Listing notes should also go through a
// parent-entity tenant check before returning bodies.
