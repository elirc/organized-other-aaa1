/*
 * What this file does:
 * Verifies that a polymorphic CRM parent record exists and is accessible in the active tenant.
 * What calls it:
 * `src/services/activityService.ts`, `src/services/noteService.ts`, and custom-field workflows.
 * What it calls:
 * Lead, contact, and deal repositories.
 * Junior gotcha:
 * Polymorphic `entityId` values cannot be trusted without checking the matching `entityType`.
 */

import { EntityType } from "@prisma/client";
import { notFound } from "@/lib/http/errors";
import { findContactForAccess, findContactForWrite } from "@/repositories/contactRepository";
import { findDealForAccess, findDealForWrite } from "@/repositories/dealRepository";
import { findLeadById, findLeadForWrite } from "@/repositories/leadRepository";
import type { AuthContext } from "@/types/auth";

export async function assertEntityAccess(context: AuthContext, entityType: EntityType, entityId: string) {
  const entity =
    entityType === EntityType.LEAD
      ? await findLeadById(context, entityId)
      : entityType === EntityType.CONTACT
        ? await findContactForAccess(context, entityId)
        : await findDealForAccess(context, entityId);

  if (!entity) {
    throw notFound(`${entityType.toLowerCase()} not found`);
  }

  // ⚠️ SENIOR NOTE: This is the guard that makes notes and activities safe despite using polymorphic IDs.
  return entity;
}

export async function assertEntityWriteAccess(context: AuthContext, entityType: EntityType, entityId: string) {
  const entity =
    entityType === EntityType.LEAD
      ? await findLeadForWrite(context, entityId)
      : entityType === EntityType.CONTACT
        ? await findContactForWrite(context, entityId)
        : await findDealForWrite(context, entityId);

  if (!entity) {
    throw notFound(`${entityType.toLowerCase()} not found`);
  }

  // ⚠️ SENIOR NOTE: Sharing and mutable child resources use WRITE access, not merely "can see this record".
  return entity;
}
