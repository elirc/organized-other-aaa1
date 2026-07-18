/*
 * What this file does:
 * Persists tenant-scoped workflow rules and queries the active rules for a domain event.
 * What calls it:
 * `src/services/workflowRuleService.ts`.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * Workflow rules are tenant policy, not global automation config.
 */

import { DomainEventType } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { WorkflowActionTypeValue } from "@/types/automation";
import type { AuthContext } from "@/types/auth";

type WorkflowRuleDb = { workflowRule: any };

export async function createWorkflowRule(
  context: AuthContext,
  input: {
    name: string;
    eventType: DomainEventType;
    filters?: unknown;
    actionType: WorkflowActionTypeValue;
    actionConfig: unknown;
  },
  db: WorkflowRuleDb = prisma as unknown as WorkflowRuleDb
) {
  return db.workflowRule.create({
    data: {
      ...input,
      // Tenant scoping decision: workflow policies belong to the active tenant and are attributable to one actor.
      tenantId: context.tenantId,
      createdById: context.userId
    }
  });
}

export async function listWorkflowRules(context: AuthContext, db: WorkflowRuleDb = prisma as unknown as WorkflowRuleDb) {
  return db.workflowRule.findMany({
    where: tenantScope(context),
    orderBy: { createdAt: "desc" },
    include: { createdBy: { select: { id: true, name: true, email: true } } }
  });
}

export async function listActiveWorkflowRulesForEvent(
  tenantId: string,
  eventType: DomainEventType,
  db: WorkflowRuleDb = prisma as unknown as WorkflowRuleDb
) {
  return db.workflowRule.findMany({
    where: { tenantId, eventType, isActive: true },
    orderBy: { createdAt: "asc" }
  });
}

// ⚠️ SENIOR NOTE: The worker only loads active rules for the claimed tenant event. Cross-tenant automation
// would be a major product decision, not a small repository tweak.
