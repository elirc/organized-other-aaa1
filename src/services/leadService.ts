/*
 * What this file does:
 * Owns lead business operations: listing, creation, assignment, and audit logging.
 * What calls it:
 * `src/app/api/leads/route.ts` and docs flow traces.
 * What it calls:
 * Lead repository, ownership service, search index service, and audit/outbox repositories.
 * Junior gotcha:
 * Putting owner assignment rules in React would let API callers bypass them.
 */

import { DomainEventType, EntityType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { notFound } from "@/lib/http/errors";
import { createLeadSchema } from "@/lib/validation/leadSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as leadRepository from "@/repositories/leadRepository";
import { emitDomainEvent } from "@/services/domainEventService";
import { resolveAssignableOwner } from "@/services/ownershipService";
import { markEntitySearchDocumentDeleted, syncLeadSearchDocument } from "@/services/searchIndexService";
import type { AuthContext } from "@/types/auth";
import type { ListQueryInput } from "@/types/domain";
import type { z } from "zod";

export type CreateLeadInput = z.infer<typeof createLeadSchema>;

export async function listLeads(context: AuthContext, query: ListQueryInput) {
  return leadRepository.listLeads(context, query);
}

export async function createLead(context: AuthContext, input: CreateLeadInput) {
  const ownerId = await resolveAssignableOwner(context, input.ownerId);
  return prisma.$transaction(async (tx) => {
    const lead = await leadRepository.createLead(
      context,
      {
        firstName: input.firstName,
        lastName: input.lastName,
        companyName: input.companyName,
        email: input.email,
        phone: input.phone,
        source: input.source,
        status: input.status,
        estimatedValue: input.estimatedValue,
        ownerId
      },
      tx
    );

    await writeAuditLog(
      context,
      {
        action: "lead.created",
        entityType: EntityType.LEAD,
        entityId: lead.id,
        metadata: { ownerId }
      },
      tx
    );

    await emitDomainEvent(
      context,
      {
        eventType: DomainEventType.LEAD_CREATED,
        aggregateType: EntityType.LEAD,
        aggregateId: lead.id,
        payload: { leadId: lead.id, ownerId, source: lead.source }
      },
      tx
    );

    await syncLeadSearchDocument(context, lead, tx);

    // ⚠️ SENIOR NOTE: Lead row, audit row, outbox row, and search doc share one transaction so internal read
    // models cannot drift from the source write during retries or partial failures.
    return lead;
  });
}

export async function deleteLead(context: AuthContext, leadId: string) {
  const existing = await leadRepository.findLeadById(context, leadId);
  if (!existing) {
    throw notFound("Lead not found");
  }

  await prisma.$transaction(async (tx) => {
    await leadRepository.softDeleteLead(context, leadId, tx);
    await writeAuditLog(
      context,
      {
        action: "lead.deleted",
        entityType: EntityType.LEAD,
        entityId: leadId,
        before: existing,
        after: { deletedAt: new Date().toISOString(), deletedById: context.userId }
      },
      tx
    );
    await markEntitySearchDocumentDeleted(context.tenantId, EntityType.LEAD, leadId, tx);
  });

  // ⚠️ SENIOR NOTE: Soft delete is audited with a before snapshot because deleted records disappear from
  // normal list queries and become harder to reconstruct later.
  return { id: leadId, deleted: true };
}
