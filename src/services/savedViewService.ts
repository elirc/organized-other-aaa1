/*
 * What this file does:
 * Owns saved-view creation rules and tenant-local sharing behavior.
 * What calls it:
 * `src/app/api/saved-views/route.ts`.
 * What it calls:
 * Saved view repository and auth errors.
 * Junior gotcha:
 * Validating saved views only when they are used lets bad filters break the app later.
 */

import { Prisma } from "@prisma/client";
import { forbidden } from "@/lib/http/errors";
import { createSavedViewSchema } from "@/lib/validation/savedViewSchemas";
import * as savedViewRepository from "@/repositories/savedViewRepository";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateSavedViewInput = z.infer<typeof createSavedViewSchema>;

export async function listSavedViews(context: AuthContext) {
  return savedViewRepository.listSavedViews(context);
}

export async function createSavedView(context: AuthContext, input: CreateSavedViewInput) {
  if (context.visibility === "owned" && input.isShared) {
    throw forbidden("Sales reps cannot create shared tenant views");
  }

  const view = await savedViewRepository.createSavedView(context, {
    entityType: input.entityType,
    name: input.name,
    filters: input.filters as Prisma.InputJsonValue,
    columns: input.columns as Prisma.InputJsonValue,
    isShared: input.isShared
  });

  // ⚠️ SENIOR NOTE: Shared saved views are intentionally limited to managers/admins because they affect
  // other users' workflows and can create high-cost filter defaults.
  return view;
}
