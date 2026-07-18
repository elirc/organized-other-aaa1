/*
 * What this file does:
 * Validates deal approval request and decision payloads.
 * What calls it:
 * Deal approval API routes and `src/services/approvalService.ts`.
 * What it calls:
 * Zod.
 * Junior gotcha:
 * Approval decisions should be tiny explicit commands, not generic PATCH payloads.
 */

import { ApprovalStatus } from "@prisma/client";
import { z } from "zod";

export const createDealApprovalRequestSchema = z.object({
  reviewerId: z.string().min(1).optional(),
  requestComment: z.string().max(500).optional()
});

export const decideDealApprovalRequestSchema = z.object({
  status: z.enum([ApprovalStatus.APPROVED, ApprovalStatus.REJECTED]),
  decisionComment: z.string().max(500).optional()
});

// ⚠️ SENIOR NOTE: The schema only accepts terminal decision states; services enforce pending-state transitions.
