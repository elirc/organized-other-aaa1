/*
 * What this file does:
 * Owns business rules for sharing leads, contacts, and deals with users or teams.
 * What calls it:
 * `src/app/api/record-shares/route.ts` and `src/app/api/record-shares/[shareId]/route.ts`.
 * What it calls:
 * Record share, membership, team, audit, and entity access services.
 * Junior gotcha:
 * Sharing is authorization data; it must check both the source record and the recipient tenant membership.
 */

import { EntityType } from "@prisma/client";
import { badRequest, notFound } from "@/lib/http/errors";
import { createRecordShareSchema, recordShareListQuerySchema } from "@/lib/validation/recordShareSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { findMembershipForUser } from "@/repositories/membershipRepository";
import {
  createRecordShare,
  entityShareField,
  findRecordShareById,
  listRecordShares,
  revokeRecordShare as revokeRecordShareRepository
} from "@/repositories/recordShareRepository";
import { findTeamInTenant } from "@/repositories/teamRepository";
import { assertEntityWriteAccess } from "@/services/entityAccessService";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type CreateRecordShareInput = z.infer<typeof createRecordShareSchema>;
export type RecordShareListQueryInput = z.infer<typeof recordShareListQuerySchema>;

export async function shareRecord(context: AuthContext, input: CreateRecordShareInput) {
  await assertEntityWriteAccess(context, input.entityType, input.entityId);

  if (input.expiresAt && input.expiresAt <= new Date()) {
    throw badRequest("Share expiration must be in the future");
  }

  if (input.sharedWithUserId) {
    if (input.sharedWithUserId === context.userId) {
      throw badRequest("A record cannot be shared with yourself");
    }

    if (!(await findMembershipForUser(context, input.sharedWithUserId))) {
      throw badRequest("Shared user must belong to the active tenant");
    }
  }

  if (input.sharedWithTeamId && !(await findTeamInTenant(context, input.sharedWithTeamId))) {
    throw badRequest("Shared team must belong to the active tenant");
  }

  const recordField = entityShareField(input.entityType);
  const share = await createRecordShare(context, {
    entityType: input.entityType,
    [recordField]: input.entityId,
    sharedWithUserId: input.sharedWithUserId,
    sharedWithTeamId: input.sharedWithTeamId,
    access: input.access,
    expiresAt: input.expiresAt
  });

  await writeAuditLog(context, {
    action: "record.shared",
    entityType: input.entityType,
    entityId: input.entityId,
    metadata: {
      shareId: share.id,
      access: input.access,
      sharedWithUserId: input.sharedWithUserId,
      sharedWithTeamId: input.sharedWithTeamId
    }
  });

  // ⚠️ SENIOR NOTE: The share is written only after recipient membership is tenant-verified.
  return share;
}

export async function getRecordShares(context: AuthContext, input: RecordShareListQueryInput) {
  await assertEntityWriteAccess(context, input.entityType, input.entityId);
  return listRecordShares(context, input);
}

export async function revokeRecordShare(context: AuthContext, shareId: string) {
  const share = await findRecordShareById(context, shareId);
  if (!share || share.revokedAt) {
    throw notFound("Record share not found");
  }

  const entityId = share.leadId ?? share.contactId ?? share.dealId;
  if (!entityId) {
    throw badRequest("Record share is missing its target entity");
  }

  await assertEntityWriteAccess(context, share.entityType, entityId);
  await revokeRecordShareRepository(context, shareId);
  await writeAuditLog(context, {
    action: "record.share_revoked",
    entityType: share.entityType,
    entityId,
    metadata: { shareId, sharedWithUserId: share.sharedWithUserId, sharedWithTeamId: share.sharedWithTeamId }
  });

  return { id: shareId, revoked: true };
}

export function auditEntityTypeForShare(entityType: EntityType) {
  return entityType;
}
