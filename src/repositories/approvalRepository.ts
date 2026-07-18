/*
 * What this file does:
 * Persists deal approval requests and decision state.
 * What calls it:
 * `src/services/approvalService.ts`, reminder workers, and deal stage transition checks.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Approval decisions must be scoped by tenant and deal, not just approval request ID.
 */

import { ApprovalStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type ApprovalDb = Pick<typeof prisma, "dealApprovalRequest">;

export async function createApprovalRequest(
  context: AuthContext,
  input: Omit<Prisma.DealApprovalRequestUncheckedCreateInput, "tenantId" | "requestedById">,
  db: ApprovalDb = prisma
) {
  return db.dealApprovalRequest.create({
    data: {
      ...input,
      // Tenant scoping decision: requester identity comes from AuthContext, never request JSON.
      tenantId: context.tenantId,
      requestedById: context.userId
    }
  });
}

export async function listApprovalRequests(context: AuthContext, dealId: string, db: ApprovalDb = prisma) {
  return db.dealApprovalRequest.findMany({
    where: {
      ...tenantScope(context),
      dealId
    },
    orderBy: { createdAt: "desc" },
    include: {
      requestedBy: { select: { id: true, name: true, email: true } },
      reviewer: { select: { id: true, name: true, email: true } }
    }
  });
}

export async function findPendingApprovalForDeal(context: AuthContext, dealId: string, db: ApprovalDb = prisma) {
  return db.dealApprovalRequest.findFirst({
    where: {
      ...tenantScope(context),
      dealId,
      status: ApprovalStatus.PENDING
    },
    orderBy: { createdAt: "desc" }
  });
}

export async function findLatestApprovedApproval(context: AuthContext, dealId: string, db: ApprovalDb = prisma) {
  return db.dealApprovalRequest.findFirst({
    where: {
      ...tenantScope(context),
      dealId,
      status: ApprovalStatus.APPROVED
    },
    orderBy: { decidedAt: "desc" }
  });
}

export async function findApprovalRequest(
  context: AuthContext,
  dealId: string,
  approvalRequestId: string,
  db: ApprovalDb = prisma
) {
  return db.dealApprovalRequest.findFirst({
    where: {
      id: approvalRequestId,
      ...tenantScope(context),
      dealId
    }
  });
}

export async function decideApprovalRequest(
  context: AuthContext,
  approvalRequestId: string,
  input: { status: ApprovalStatus; decisionComment?: string },
  db: ApprovalDb = prisma
) {
  return db.dealApprovalRequest.updateMany({
    where: {
      id: approvalRequestId,
      // Tenant scoping decision: approval request IDs alone are not safe write guards.
      ...tenantScope(context),
      status: ApprovalStatus.PENDING
    },
    data: {
      status: input.status,
      reviewerId: context.userId,
      decisionComment: input.decisionComment,
      decidedAt: new Date()
    }
  });
}

export async function listApprovalRequestsNeedingReminder(limit = 25, db: ApprovalDb = prisma) {
  return db.dealApprovalRequest.findMany({
    where: {
      status: ApprovalStatus.PENDING,
      reviewerId: { not: null },
      lastReminderAt: null
    } as never,
    orderBy: { createdAt: "asc" },
    take: limit
  });
}

export async function markApprovalReminderSent(tenantId: string, approvalRequestId: string, db: ApprovalDb = prisma) {
  return db.dealApprovalRequest.updateMany({
    where: { id: approvalRequestId, tenantId, status: ApprovalStatus.PENDING, lastReminderAt: null } as never,
    data: { lastReminderAt: new Date() } as never
  });
}

// ⚠️ SENIOR NOTE: The repository only changes pending approvals. Services decide who may approve.
