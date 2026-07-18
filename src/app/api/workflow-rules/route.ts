/*
 * What this file does:
 * Exposes workflow rule listing and creation.
 * What calls it:
 * Admin workflow settings UI and REST clients.
 * What it calls:
 * `withAuth`, workflow validation, and `src/services/workflowRuleService.ts`.
 * Junior gotcha:
 * Workflow rules are tenant policy and should not be writable by normal reps.
 */

import type { NextRequest } from "next/server";
import { created, ok } from "@/lib/http/responses";
import { readJson } from "@/lib/http/readJson";
import { withAuth } from "@/lib/middleware/withAuth";
import { createWorkflowRuleSchema } from "@/lib/validation/workflowRuleSchemas";
import * as workflowRuleService from "@/services/workflowRuleService";

export async function GET(request: NextRequest) {
  return withAuth(request, "workflowRule:manage", async (context) => {
    const rules = await workflowRuleService.listWorkflowRules(context);
    return ok(rules);
  });
}

export async function POST(request: NextRequest) {
  return withAuth(request, "workflowRule:manage", async (context) => {
    const input = createWorkflowRuleSchema.parse(await readJson(request));
    const rule = await workflowRuleService.createWorkflowRule(context, input);
    return created(rule);
  });
}
