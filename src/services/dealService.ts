/*
 * What this file does:
 * Owns deal creation and stage transition business rules.
 * What calls it:
 * `src/app/api/deals/route.ts`, `src/app/api/deals/[dealId]/stage/route.ts`, and tests.
 * What it calls:
 * Deal, pipeline, contact, lead, audit repositories, ownership service, search index service, and Prisma transactions.
 * Junior gotcha:
 * Updating stageId without validating pipeline and closed-state rules corrupts pipeline reporting.
 */

import { DealStatus, DomainEventType, EntityType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { badRequest, conflict, notFound } from "@/lib/http/errors";
import { createDealSchema, moveDealStageSchema } from "@/lib/validation/dealSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import { findContactInTenant } from "@/repositories/contactRepository";
import * as dealRepository from "@/repositories/dealRepository";
import { findLeadInTenant } from "@/repositories/leadRepository";
import { findPipelineInTenant, findStageInTenant } from "@/repositories/pipelineRepository";
import { assertDealCanCloseWon } from "@/services/approvalService";
import { emitDomainEvent } from "@/services/domainEventService";
import { resolveAssignableOwner } from "@/services/ownershipService";
import { markEntitySearchDocumentDeleted, syncDealSearchDocument } from "@/services/searchIndexService";
import type { AuthContext } from "@/types/auth";
import type { ListQueryInput } from "@/types/domain";
import type { z } from "zod";

export type CreateDealInput = z.infer<typeof createDealSchema>;
export type MoveDealStageInput = z.infer<typeof moveDealStageSchema>;

type DealForTransition = {
  status: DealStatus;
  pipelineId: string;
  stage: { sortOrder: number };
};

type TargetStage = {
  id: string;
  pipelineId: string;
  isClosedWon: boolean;
  isClosedLost: boolean;
};

export async function listDeals(context: AuthContext, query: ListQueryInput) {
  return dealRepository.listDeals(context, query);
}

export async function createDeal(context: AuthContext, input: CreateDealInput) {
  const pipeline = await findPipelineInTenant(context, input.pipelineId);
  if (!pipeline) {
    throw notFound("Pipeline not found");
  }

  const stage = pipeline.stages.find((candidate) => candidate.id === input.stageId);
  if (!stage) {
    throw badRequest("Stage must belong to the selected pipeline");
  }

  if (input.contactId && !(await findContactInTenant(context, input.contactId))) {
    throw notFound("Contact not found");
  }

  if (input.leadId && !(await findLeadInTenant(context, input.leadId))) {
    throw notFound("Lead not found");
  }

  const ownerId = await resolveAssignableOwner(context, input.ownerId);
  return prisma.$transaction(async (tx) => {
    const deal = await dealRepository.createDeal(
      context,
      {
        name: input.name,
        amount: input.amount,
        pipelineId: input.pipelineId,
        stageId: input.stageId,
        contactId: input.contactId,
        leadId: input.leadId,
        ownerId,
        forecastCategory: input.forecastCategory,
        expectedCloseDate: input.expectedCloseDate
      },
      tx
    );

    await writeAuditLog(
      context,
      {
        action: "deal.created",
        entityType: EntityType.DEAL,
        entityId: deal.id,
        metadata: { ownerId, pipelineId: input.pipelineId, stageId: input.stageId }
      },
      tx
    );

    await syncDealSearchDocument(context, deal, tx);

    // ⚠️ SENIOR NOTE: Stage verification uses the already tenant-scoped pipeline with its stages. This prevents
    // a caller from creating a deal in one tenant's pipeline but another tenant's stage.
    return deal;
  });
}

export function assertValidStageTransition(deal: DealForTransition, targetStage: TargetStage) {
  if (deal.status !== DealStatus.OPEN) {
    throw conflict("Closed deals cannot be moved to another stage");
  }

  if (targetStage.pipelineId !== deal.pipelineId) {
    throw badRequest("Target stage must belong to the deal pipeline");
  }

  if (targetStage.isClosedWon && targetStage.isClosedLost) {
    throw badRequest("A pipeline stage cannot be both won and lost");
  }

  // ⚠️ SENIOR NOTE: We allow forward and backward movement while the deal is open because many CRMs do.
  // The irreversible boundary is closing the deal, not changing sort order.
  if (targetStage.isClosedWon) {
    return { status: DealStatus.WON, wonAt: new Date(), lostAt: null };
  }

  if (targetStage.isClosedLost) {
    return { status: DealStatus.LOST, wonAt: null, lostAt: new Date() };
  }

  return { status: DealStatus.OPEN, wonAt: null, lostAt: null };
}

export async function moveDealToStage(context: AuthContext, dealId: string, input: MoveDealStageInput) {
  return prisma.$transaction(async (tx) => {
    const deal = await dealRepository.findDealForUpdate(context, dealId, tx);
    if (!deal) {
      throw notFound("Deal not found");
    }

    const stage = await findStageInTenant(context, input.stageId, tx);
    if (!stage) {
      throw notFound("Target stage not found");
    }

    const transition = assertValidStageTransition(deal, stage);
    if (transition.status === DealStatus.WON) {
      await assertDealCanCloseWon(context, dealId, tx);
    }

    await dealRepository.updateDealStage(context, dealId, { stageId: stage.id, ...transition }, tx);
    const updated = await dealRepository.getDealAfterWrite(context, dealId, tx);

    await writeAuditLog(
      context,
      {
        action: "deal.stage_moved",
        entityType: EntityType.DEAL,
        entityId: dealId,
        metadata: {
          fromStageId: deal.stage.id,
          toStageId: stage.id,
          reason: input.reason,
          status: transition.status
        }
      },
      tx
    );

    if (transition.status === DealStatus.WON) {
      await emitDomainEvent(
        context,
        {
          eventType: DomainEventType.DEAL_WON,
          aggregateType: EntityType.DEAL,
          aggregateId: dealId,
          payload: { dealId, stageId: stage.id }
        },
        tx
      );
    }

    if (updated) {
      await syncDealSearchDocument(context, updated, tx);
    }

    return updated;
  });
}

export async function deleteDeal(context: AuthContext, dealId: string) {
  const existing = await dealRepository.findDealForAccess(context, dealId);
  if (!existing) {
    throw notFound("Deal not found");
  }

  await prisma.$transaction(async (tx) => {
    await dealRepository.softDeleteDeal(context, dealId, tx);
    await writeAuditLog(
      context,
      {
        action: "deal.deleted",
        entityType: EntityType.DEAL,
        entityId: dealId,
        before: existing,
        after: { deletedAt: new Date().toISOString(), deletedById: context.userId }
      },
      tx
    );
    await markEntitySearchDocumentDeleted(context.tenantId, EntityType.DEAL, dealId, tx);
  });

  // ⚠️ SENIOR NOTE: We soft-delete deals instead of hard-deleting because revenue history and audit trails
  // often need to be reconstructed for finance or compliance.
  return { id: dealId, deleted: true };
}
