import { ApprovalStatus } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/http/errors";
import {
  assertDealCanCloseWon,
  evaluateDealApprovalRequirement
} from "@/services/approvalService";
import type { AuthContext } from "@/types/auth";

describe("deal approval workflow", () => {
  it("requires approval for large deals or high-discount line items", () => {
    // Why this matters: approval policy must be deterministic and readable outside route handlers.
    // This catches bugs where threshold logic is duplicated differently across UI and API code.
    const requirement = evaluateDealApprovalRequirement({
      id: "deal_1",
      amount: 150000,
      lineItems: [{ discountPercent: 25 }]
    });

    expect(requirement.required).toBe(true);
    expect(requirement.reasons).toEqual(["LARGE_DEAL", "HIGH_DISCOUNT"]);
  });

  it("rejects closing won when the latest approval does not cover the current amount", async () => {
    // Why this matters: approvals must not become blank checks. This catches stale-approval bugs where a deal
    // is approved at one amount and then increased before close-won.
    const context = {
      userId: "manager_1",
      tenantId: "tenant_acme",
      orgRole: "SALES_MANAGER",
      platformRole: "USER",
      visibility: "team",
      visibleOwnerIds: ["manager_1", "rep_1"],
      visibleTeamIds: ["team_revenue"]
    } satisfies AuthContext;
    const dealFindFirst = vi.fn(async () => ({
      id: "deal_1",
      amount: 150000,
      lineItems: []
    }));
    const approvalFindFirst = vi.fn(async () => ({
      id: "approval_1",
      requestedAmount: 100000,
      requestedMaxDiscountPercent: 0,
      status: ApprovalStatus.APPROVED
    }));

    await expect(
      assertDealCanCloseWon(context, "deal_1", {
        deal: { findFirst: dealFindFirst },
        dealApprovalRequest: { findFirst: approvalFindFirst }
      } as never)
    ).rejects.toBeInstanceOf(AppError);
  });
});
