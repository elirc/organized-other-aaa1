/*
 * What this file does:
 * Owns duplicate candidate scoring and contact merge orchestration.
 * What calls it:
 * `src/app/api/duplicates/route.ts` and `src/app/api/record-merges/route.ts`.
 * What it calls:
 * Duplicate, merge, audit, search, entity access, and outbox repositories/services.
 * Junior gotcha:
 * Duplicate detection and merge are separate workflows; candidates are suggestions, merge is destructive.
 */

import { DomainEventType, EntityType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { badRequest, notFound } from "@/lib/http/errors";
import { duplicateSearchQuerySchema, mergeRecordsSchema } from "@/lib/validation/duplicateSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { findDuplicateCandidates } from "@/repositories/duplicateRepository";
import { mergeContacts } from "@/repositories/recordMergeRepository";
import { assertEntityWriteAccess } from "@/services/entityAccessService";
import { emitDomainEvent } from "@/services/domainEventService";
import { markEntitySearchDocumentDeleted, syncContactSearchDocument } from "@/services/searchIndexService";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export type DuplicateSearchInput = z.infer<typeof duplicateSearchQuerySchema>;
export type MergeRecordsInput = z.infer<typeof mergeRecordsSchema>;

type Candidate = {
  id: string;
  email?: string | null;
  phone?: string | null;
  companyName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
};

export async function searchDuplicates(context: AuthContext, input: DuplicateSearchInput) {
  const normalized = normalizeDuplicateInput(input);
  const candidates = await findDuplicateCandidates(context, normalized);

  return candidates.map((candidate) => ({
    candidate,
    ...scoreCandidate(normalized, candidate)
  }));
}

export async function mergeRecords(context: AuthContext, input: MergeRecordsInput) {
  if (input.sourceEntityId === input.targetEntityId) {
    throw badRequest("Source and target records must be different");
  }

  if (input.entityType !== EntityType.CONTACT) {
    throw badRequest("Only contact merges are currently supported");
  }

  await assertEntityWriteAccess(context, EntityType.CONTACT, input.sourceEntityId);
  await assertEntityWriteAccess(context, EntityType.CONTACT, input.targetEntityId);

  const result = await prisma.$transaction(async (tx) => {
    const merged = await mergeContacts(
      context,
      {
        sourceEntityId: input.sourceEntityId,
        targetEntityId: input.targetEntityId,
        preferSourceFields: input.fieldStrategy.preferSourceFields
      },
      tx
    );

    if (!merged) {
      return null;
    }

    await writeAuditLog(
      context,
      {
        action: "record.merged",
        entityType: EntityType.CONTACT,
        entityId: input.targetEntityId,
        before: merged.source,
        after: { target: merged.target, mergeId: merged.merge.id, moved: merged.moved },
        metadata: {
          sourceEntityId: input.sourceEntityId,
          targetEntityId: input.targetEntityId,
          strategy: input.fieldStrategy
        }
      },
      tx
    );

    await emitDomainEvent(
      context,
      {
        eventType: DomainEventType.RECORD_MERGED,
        aggregateType: EntityType.CONTACT,
        aggregateId: input.targetEntityId,
        payload: {
          mergeId: merged.merge.id,
          sourceEntityId: input.sourceEntityId,
          targetEntityId: input.targetEntityId,
          moved: merged.moved
        }
      },
      tx
    );

    await syncContactSearchDocument(context, merged.target, tx);
    await markEntitySearchDocumentDeleted(context.tenantId, EntityType.CONTACT, merged.source.id, tx);

    return merged;
  });

  if (!result) {
    throw notFound("Source or target contact not found");
  }

  // ⚠️ SENIOR NOTE: The source is soft-deleted only after child records move inside the transaction, and the
  // search read model is updated in that same transaction to keep lookups honest.
  return result;
}

function normalizeDuplicateInput(input: DuplicateSearchInput) {
  return {
    ...input,
    email: input.email?.trim().toLowerCase(),
    phone: input.phone ? normalizePhone(input.phone) : undefined,
    companyName: input.companyName?.trim(),
    name: input.name?.trim()
  };
}

export function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

export function scoreCandidate(input: ReturnType<typeof normalizeDuplicateInput>, candidate: Candidate) {
  const reasons: string[] = [];
  let score = 0;

  if (input.email && candidate.email?.toLowerCase() === input.email) {
    reasons.push("EMAIL_EXACT");
    score += 60;
  }

  if (input.phone && candidate.phone && normalizePhone(candidate.phone) === input.phone) {
    reasons.push("PHONE_EXACT");
    score += 25;
  }

  if (input.companyName && candidate.companyName?.toLowerCase().includes(input.companyName.toLowerCase())) {
    reasons.push("COMPANY_SIMILAR");
    score += 10;
  }

  const candidateName = `${candidate.firstName ?? ""} ${candidate.lastName ?? ""}`.trim().toLowerCase();
  if (input.name && candidateName.includes(input.name.toLowerCase())) {
    reasons.push("NAME_SIMILAR");
    score += 10;
  }

  return { score: Math.min(score, 100), reasons };
}
