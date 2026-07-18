/*
 * What this file does:
 * Validates workflow rule creation payloads.
 * What calls it:
 * Workflow rule routes and docs.
 * What it calls:
 * Zod, Prisma enums, and local workflow action constants.
 * Junior gotcha:
 * Workflow rules are policy, not arbitrary scripts, so the payload shape should stay constrained.
 */

import { ActivityType, DomainEventType, EntityType } from "@prisma/client";
import { z } from "zod";
import { workflowActionTypes } from "@/types/automation";

export const createWorkflowRuleSchema = z.object({
  name: z.string().min(2).max(120),
  eventType: z.nativeEnum(DomainEventType),
  filters: z
    .object({
      aggregateType: z.nativeEnum(EntityType).optional(),
      payloadEquals: z.record(z.union([z.string(), z.number(), z.boolean()])).optional()
    })
    .optional(),
  actionType: z.enum([workflowActionTypes.CREATE_NOTIFICATION, workflowActionTypes.CREATE_ACTIVITY]),
  actionConfig: z
    .object({
      staticUserId: z.string().min(1).optional(),
      payloadUserField: z.string().min(1).optional(),
      titleTemplate: z.string().min(1).optional(),
      bodyTemplate: z.string().min(1).optional(),
      linkUrlTemplate: z.string().min(1).optional(),
      type: z.nativeEnum(ActivityType).optional(),
      subjectTemplate: z.string().min(1).optional(),
      dueInHours: z.number().int().positive().optional()
    })
    .superRefine((value, ctx) => {
      if (Boolean(value.staticUserId) === Boolean(value.payloadUserField)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Workflow action must target exactly one user source",
          path: ["staticUserId"]
        });
      }
    })
});

// ⚠️ SENIOR NOTE: Deep action validation still happens in the service because tenant membership checks require
// database access and because the required fields depend on `actionType`.
