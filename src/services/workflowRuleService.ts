/*
 * What this file does:
 * Owns workflow rule validation and applies active rules to durable domain events.
 * What calls it:
 * `src/app/api/workflow-rules/route.ts` and `src/lib/jobs/outboxWorker.ts`.
 * What it calls:
 * Workflow rule, notification, membership, and activity repositories.
 * Junior gotcha:
 * Workflow automation must be driven from durable triggers. Running it only in the original request path
 * creates duplicate or missing side effects under retries.
 */

import { ActivityType, DomainEventType, EntityType } from "@prisma/client";
import { badRequest } from "@/lib/http/errors";
import { createActivityForWorkflow } from "@/repositories/activityRepository";
import { findMembershipForUser } from "@/repositories/membershipRepository";
import * as workflowRuleRepository from "@/repositories/workflowRuleRepository";
import { createWorkflowNotification } from "@/services/notificationService";
import { notificationTypes, workflowActionTypes, type WorkflowActionTypeValue } from "@/types/automation";
import type { AuthContext } from "@/types/auth";

type WorkflowRuleFilters = {
  aggregateType?: EntityType;
  payloadEquals?: Record<string, string | number | boolean>;
};

type NotificationActionConfig = {
  staticUserId?: string;
  payloadUserField?: string;
  titleTemplate: string;
  bodyTemplate: string;
  linkUrlTemplate?: string;
};

type ActivityActionConfig = {
  staticUserId?: string;
  payloadUserField?: string;
  type: ActivityType;
  subjectTemplate: string;
  bodyTemplate?: string;
  dueInHours?: number;
};

type WorkflowEvent = {
  id: string;
  tenantId: string;
  eventType: DomainEventType;
  aggregateType?: EntityType | null;
  aggregateId?: string | null;
  payload: unknown;
  createdAt?: Date;
};

type PersistedWorkflowRule = {
  id: string;
  filters?: unknown;
  actionType: WorkflowActionTypeValue;
  actionConfig: unknown;
};

export async function listWorkflowRules(context: AuthContext) {
  return workflowRuleRepository.listWorkflowRules(context);
}

export async function createWorkflowRule(
  context: AuthContext,
  input: {
    name: string;
    eventType: DomainEventType;
    filters?: WorkflowRuleFilters;
    actionType: WorkflowActionTypeValue;
    actionConfig: unknown;
  }
) {
  const filters = parseWorkflowFilters(input.filters);
  const actionConfig = await validateWorkflowActionConfig(context, input.actionType, input.actionConfig);

  return workflowRuleRepository.createWorkflowRule(context, {
    name: input.name,
    eventType: input.eventType,
    filters,
    actionType: input.actionType,
    actionConfig
  });
}

export async function applyWorkflowRulesForEvent(event: WorkflowEvent) {
  const rules = (await workflowRuleRepository.listActiveWorkflowRulesForEvent(
    event.tenantId,
    event.eventType
  )) as PersistedWorkflowRule[];
  let triggeredRules = 0;

  for (const rule of rules) {
    if (!matchesWorkflowRule(event, rule)) {
      continue;
    }

    await applyWorkflowRuleAction(event, rule);
    triggeredRules += 1;
  }

  return { triggeredRules };
}

function parseWorkflowFilters(filters?: WorkflowRuleFilters) {
  if (!filters) {
    return undefined;
  }

  return {
    aggregateType: filters.aggregateType,
    payloadEquals: filters.payloadEquals
  };
}

async function validateWorkflowActionConfig(
  context: AuthContext,
  actionType: WorkflowActionTypeValue,
  actionConfig: unknown
) {
  if (!actionConfig || typeof actionConfig !== "object") {
    throw badRequest("Workflow action config must be an object");
  }

  if (actionType === workflowActionTypes.CREATE_NOTIFICATION) {
    const config = actionConfig as NotificationActionConfig;
    if ((!config.staticUserId && !config.payloadUserField) || (config.staticUserId && config.payloadUserField)) {
      throw badRequest("Notification actions must target exactly one user source");
    }
    if (config.staticUserId && !(await findMembershipForUser(context, config.staticUserId))) {
      throw badRequest("Notification target user must belong to the active tenant");
    }
    if (!config.titleTemplate || !config.bodyTemplate) {
      throw badRequest("Notification actions require titleTemplate and bodyTemplate");
    }
    return config;
  }

  const config = actionConfig as ActivityActionConfig;
  if ((!config.staticUserId && !config.payloadUserField) || (config.staticUserId && config.payloadUserField)) {
    throw badRequest("Activity actions must target exactly one assignee source");
  }
  if (config.staticUserId && !(await findMembershipForUser(context, config.staticUserId))) {
    throw badRequest("Activity assignee must belong to the active tenant");
  }
  if (!config.subjectTemplate) {
    throw badRequest("Activity actions require subjectTemplate");
  }
  return config;
}

function matchesWorkflowRule(event: WorkflowEvent, rule: PersistedWorkflowRule) {
  const filters = (rule.filters ?? {}) as WorkflowRuleFilters;
  if (filters.aggregateType && filters.aggregateType !== event.aggregateType) {
    return false;
  }

  const payload = (event.payload ?? {}) as Record<string, unknown>;
  if (filters.payloadEquals) {
    for (const [key, expected] of Object.entries(filters.payloadEquals)) {
      if (payload[key] !== expected) {
        return false;
      }
    }
  }

  return true;
}

async function applyWorkflowRuleAction(event: WorkflowEvent, rule: PersistedWorkflowRule) {
  if (rule.actionType === workflowActionTypes.CREATE_NOTIFICATION) {
    const config = rule.actionConfig as NotificationActionConfig;
    const userId = resolveRuleUserId(config.staticUserId, config.payloadUserField, event.payload as Record<string, unknown>);
    if (!userId) {
      return;
    }

    await createWorkflowNotification(event.tenantId, {
      userId,
      type: notificationTypes.WORKFLOW,
      title: renderTemplate(config.titleTemplate, event),
      body: renderTemplate(config.bodyTemplate, event),
      linkUrl: config.linkUrlTemplate ? renderTemplate(config.linkUrlTemplate, event) : undefined,
      metadata: { workflowRuleId: rule.id, domainEventId: event.id, eventType: event.eventType }
    });
    return;
  }

  const config = rule.actionConfig as ActivityActionConfig;
  const assignedToId = resolveRuleUserId(config.staticUserId, config.payloadUserField, event.payload as Record<string, unknown>);
  if (!assignedToId || !event.aggregateType || !event.aggregateId) {
    return;
  }

  await createActivityForWorkflow(event.tenantId, {
    entityType: event.aggregateType,
    entityId: event.aggregateId,
    assignedToId,
    type: config.type,
    subject: renderTemplate(config.subjectTemplate, event),
    body: config.bodyTemplate ? renderTemplate(config.bodyTemplate, event) : undefined,
    dueAt: config.dueInHours ? new Date(Date.now() + config.dueInHours * 60 * 60 * 1000) : undefined
  });
}

function resolveRuleUserId(staticUserId: string | undefined, payloadUserField: string | undefined, payload: Record<string, unknown>) {
  if (staticUserId) {
    return staticUserId;
  }

  if (!payloadUserField) {
    return undefined;
  }

  const value = payload[payloadUserField];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function renderTemplate(template: string, event: WorkflowEvent) {
  const payload = (event.payload ?? {}) as Record<string, unknown>;
  return template.replaceAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    if (key === "eventType") {
      return event.eventType;
    }
    if (key === "aggregateId") {
      return event.aggregateId ?? "";
    }
    return String(payload[key] ?? "");
  });
}

// ⚠️ SENIOR NOTE: Templates are intentionally tiny. Rich scripting would make rule execution much harder to
// reason about, test, and secure in a learning-oriented codebase.
