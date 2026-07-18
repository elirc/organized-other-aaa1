/*
 * What this file does:
 * Validates record-level sharing requests and list queries.
 * What calls it:
 * `src/app/api/record-shares/route.ts` and `src/services/recordShareService.ts`.
 * What it calls:
 * Zod and Prisma enums.
 * Junior gotcha:
 * Sharing input needs both a target record and a recipient; partial polymorphic input is dangerous.
 */

import { EntityType, RecordShareAccess } from "@prisma/client";
import { z } from "zod";

export const createRecordShareSchema = z
  .object({
    entityType: z.nativeEnum(EntityType),
    entityId: z.string().min(1),
    sharedWithUserId: z.string().min(1).optional(),
    sharedWithTeamId: z.string().min(1).optional(),
    access: z.nativeEnum(RecordShareAccess).default(RecordShareAccess.READ),
    expiresAt: z.coerce.date().optional()
  })
  .refine((input) => Boolean(input.sharedWithUserId) !== Boolean(input.sharedWithTeamId), {
    message: "Share must target exactly one user or team",
    path: ["sharedWithUserId"]
  });

export const recordShareListQuerySchema = z.object({
  entityType: z.nativeEnum(EntityType),
  entityId: z.string().min(1)
});

// ⚠️ SENIOR NOTE: `entityId` stays generic here; the service resolves it through tenant-aware repositories.
