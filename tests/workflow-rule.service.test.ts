import { ActivityType, DomainEventType, EntityType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listActiveWorkflowRulesForEvent: vi.fn(),
  createWorkflowNotification: vi.fn(),
  createActivityForWorkflow: vi.fn(),
  findMembershipForUser: vi.fn()
}));

vi.mock("@/repositories/workflowRuleRepository", () => ({
  listActiveWorkflowRulesForEvent: mocks.listActiveWorkflowRulesForEvent
}));

vi.mock("@/services/notificationService", () => ({
  createWorkflowNotification: mocks.createWorkflowNotification
}));

vi.mock("@/repositories/activityRepository", () => ({
  createActivityForWorkflow: mocks.createActivityForWorkflow
}));

vi.mock("@/repositories/membershipRepository", () => ({
  findMembershipForUser: mocks.findMembershipForUser
}));

import { applyWorkflowRulesForEvent, createWorkflowRule } from "@/services/workflowRuleService";
import type { AuthContext } from "@/types/auth";

describe("workflow rule service", () => {
  const ownerContext: AuthContext = {
    userId: "user_owner",
    tenantId: "tenant_acme",
    orgRole: "OWNER",
    platformRole: "USER",
    visibility: "tenant",
    visibleOwnerIds: [],
    visibleTeamIds: []
  };

  beforeEach(() => {
    mocks.listActiveWorkflowRulesForEvent.mockReset();
    mocks.createWorkflowNotification.mockReset();
    mocks.createActivityForWorkflow.mockReset();
    mocks.findMembershipForUser.mockReset();
  });

  it("applies matching notification rules from durable outbox events", async () => {
    // Why this matters: workflow automation becomes dangerous when matching logic drifts from the event contract.
    // This catches the bug class where rules exist but never fire, or fire for the wrong payload.
    mocks.listActiveWorkflowRulesForEvent.mockResolvedValue([
      {
        id: "rule_notify_owner",
        filters: { aggregateType: EntityType.LEAD, payloadEquals: { source: "Conference" } },
        actionType: "CREATE_NOTIFICATION",
        actionConfig: {
          payloadUserField: "ownerId",
          titleTemplate: "Lead from {{source}}",
          bodyTemplate: "Lead {{leadId}} needs attention"
        }
      }
    ]);

    const result = await applyWorkflowRulesForEvent({
      id: "evt_1",
      tenantId: "tenant_acme",
      eventType: DomainEventType.LEAD_CREATED,
      aggregateType: EntityType.LEAD,
      aggregateId: "lead_1",
      payload: { leadId: "lead_1", ownerId: "user_owner", source: "Conference" }
    });

    expect(result).toEqual({ triggeredRules: 1 });
    expect(mocks.createWorkflowNotification).toHaveBeenCalledWith("tenant_acme", expect.objectContaining({
      userId: "user_owner",
      title: "Lead from Conference",
      body: "Lead lead_1 needs attention"
    }));
  });

  it("rejects a workflow rule that targets a user outside the tenant", async () => {
    // Why this matters: workflow rules are tenant policy, so static assignees/recipients must still be tenant
    // members. Otherwise automation can leak work or notifications across org boundaries.
    mocks.findMembershipForUser.mockResolvedValue(null);

    await expect(
      createWorkflowRule(ownerContext, {
        name: "Assign external user",
        eventType: DomainEventType.LEAD_CREATED,
        actionType: "CREATE_ACTIVITY",
        actionConfig: {
          staticUserId: "user_external",
          type: ActivityType.TASK,
          subjectTemplate: "Follow up"
        }
      })
    ).rejects.toThrow("Activity assignee must belong to the active tenant");
  });
});
