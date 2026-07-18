/*
 * What this file does:
 * Owns deal approval request policy, request creation, and decision workflows.
 * What calls it:
 * Deal approval API routes and `src/services/dealService.ts`.
 * What it calls:
 * Deal, approval, membership, and audit repositories.
 * Junior gotcha:
 * Approval must be checked at the state transition, not only when someone clicks an approval button.
 */

import { ApprovalStatus, EntityType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { conflict, forbidden, notFound } from "@/lib/http/errors";
import { createDealApprovalRequestSchema, decideDealApprovalRequestSchema } from "@/lib/validation/approvalSchemas";
import { writeAuditLog } from "@/repositories/auditLogRepository";
import * as approvalRepository from "@/repositories/approvalRepository";
import * as dealRepository from "@/repositories/dealRepository";
import { findMembershipForUser } from "@/repositories/membershipRepository";
import type { AuthContext } from "@/types/auth";
import type { z } from "zod";

export const LARGE_DEAL_APPROVAL_AMOUNT = 100_000;
export const HIGH_DISCOUNT_APPROVAL_PERCENT = 20;

export type CreateDealApprovalRequestInput = z.infer<typeof createDealApprovalRequestSchema>;
export type DecideDealApprovalRequestInput = z.infer<typeof decideDealApprovalRequestSchema>;

type ApprovalSubject = {
  id: string;
  amount: Prisma.Decimal | number | string;
  lineItems: Array<{ discountPercent: Prisma.Decimal | number | string }>;
};

export function evaluateDealApprovalRequirement(deal: ApprovalSubject) {
  const amount = Number(deal.amount);
  const maxDiscountPercent = deal.lineItems.reduce(
    (max, item) => Math.max(max, Number(item.discountPercent)),
    0
  );
  const reasons: string[] = [];

  if (amount >= LARGE_DEAL_APPROVAL_AMOUNT) {
    reasons.push("LARGE_DEAL");
  }

  if (maxDiscountPercent >= HIGH_DISCOUNT_APPROVAL_PERCENT) {
    reasons.push("HIGH_DISCOUNT");
  }

  return { required: reasons.length > 0, reasons, amount, maxDiscountPercent };
}

export async function listDealApprovalRequests(context: AuthContext, dealId: string) {
  const deal = await dealRepository.findDealForAccess(context, dealId);
  if (!deal) {
    throw notFound("Deal not found");
  }

  return approvalRepository.listApprovalRequests(context, dealId);
}

export async function createDealApprovalRequest(
  context: AuthContext,
  dealId: string,
  input: CreateDealApprovalRequestInput
) {
  const deal = await dealRepository.findDealApprovalSubject(context, dealId);
  if (!deal) {
    throw notFound("Deal not found");
  }

  if (input.reviewerId && !(await findMembershipForUser(context, input.reviewerId))) {
    throw notFound("Reviewer not found");
  }

  const requirement = evaluateDealApprovalRequirement(deal);
  if (!requirement.required) {
    throw conflict("Deal does not currently require approval");
  }

  if (await approvalRepository.findPendingApprovalForDeal(context, dealId)) {
    throw conflict("Deal already has a pending approval request");
  }

  const request = await approvalRepository.createApprovalRequest(context, {
    dealId,
    reviewerId: input.reviewerId,
    requestComment: input.requestComment,
    policyReasons: requirement.reasons,
    requestedAmount: requirement.amount,
    requestedMaxDiscountPercent: requirement.maxDiscountPercent
  });

  await writeAuditLog(context, {
    action: "deal.approval_requested",
    entityType: EntityType.DEAL,
    entityId: dealId,
    metadata: { approvalRequestId: request.id, reasons: requirement.reasons }
  });

  // ⚠️ SENIOR NOTE: The approval request snapshots the policy inputs so later amount changes require review.
  return request;
}

export async function decideDealApprovalRequest(
  context: AuthContext,
  dealId: string,
  approvalRequestId: string,
  input: DecideDealApprovalRequestInput
) {
  const deal = await dealRepository.findDealForAccess(context, dealId);
  if (!deal) {
    throw notFound("Deal not found");
  }

  const request = await approvalRepository.findApprovalRequest(context, dealId, approvalRequestId);
  if (!request) {
    throw notFound("Approval request not found");
  }

  if (request.status !== ApprovalStatus.PENDING) {
    throw conflict("Approval request has already been decided");
  }

  if (request.reviewerId && request.reviewerId !== context.userId && context.orgRole === "SALES_MANAGER") {
    throw forbidden("Only the assigned reviewer can decide this approval");
  }

  await approvalRepository.decideApprovalRequest(context, approvalRequestId, input);

  await writeAuditLog(context, {
    action: input.status === ApprovalStatus.APPROVED ? "deal.approval_approved" : "deal.approval_rejected",
    entityType: EntityType.DEAL,
    entityId: dealId,
    before: request,
    after: { status: input.status, reviewerId: context.userId, decisionComment: input.decisionComment }
  });

  return { id: approvalRequestId, status: input.status };
}

export async function assertDealCanCloseWon(
  context: AuthContext,
  dealId: string,
  db: Pick<typeof prisma, "deal" | "dealApprovalRequest"> = prisma
) {
  const deal = await dealRepository.findDealApprovalSubject(context, dealId, db);
  if (!deal) {
    throw notFound("Deal not found");
  }

  const requirement = evaluateDealApprovalRequirement(deal);
  if (!requirement.required) {
    return;
  }

  const approval = await approvalRepository.findLatestApprovedApproval(context, dealId, db);
  const approvedSnapshotCoversCurrentDeal =
    approval &&
    Number(approval.requestedAmount) >= requirement.amount &&
    Number(approval.requestedMaxDiscountPercent) >= requirement.maxDiscountPercent;

  if (!approvedSnapshotCoversCurrentDeal) {
    throw conflict("Deal requires approval before it can be closed won", {
      reasons: requirement.reasons,
      amount: requirement.amount,
      maxDiscountPercent: requirement.maxDiscountPercent
    });
  }
}
