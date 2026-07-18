/*
 * What this file does:
 * Defines input schemas for CRM activities.
 * What calls it:
 * `src/app/api/activities/route.ts` and `src/services/activityService.ts`.
 * What it calls:
 * Zod and Prisma enums.
 * Junior gotcha:
 * Activity input must include the parent entity type and ID, then the service verifies tenant ownership.
 */

import { ActivityStatus, ActivityType, EntityType } from "@prisma/client";
import { z } from "zod";

export const createActivitySchema = z.object({
  entityType: z.nativeEnum(EntityType),
  entityId: z.string(),
  assignedToId: z.string().optional(),
  type: z.nativeEnum(ActivityType),
  status: z.nativeEnum(ActivityStatus).optional(),
  subject: z.string().min(1).max(160),
  body: z.string().max(2000).optional(),
  dueAt: z.coerce.date().optional()
});

// ⚠️ SENIOR NOTE: This schema intentionally validates shape only. The parent entity existence check belongs
// in `activityService.ts`, where it can be done with tenant context.
