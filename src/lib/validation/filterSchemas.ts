/*
 * What this file does:
 * Validates dynamic list filters and saved-view filter definitions before they become database queries.
 * What calls it:
 * API routes, `src/services/savedViewService.ts`, and tests.
 * What it calls:
 * Zod and the field allowlist in this file.
 * Junior gotcha:
 * Letting the client send arbitrary Prisma where objects is a data leak and performance footgun.
 */

import { EntityType } from "@prisma/client";
import { z } from "zod";
import type { FilterGroupInput, FilterOperator } from "@/types/domain";
import { badRequest } from "@/lib/http/errors";

const filterOperators = [
  "equals",
  "notEquals",
  "contains",
  "startsWith",
  "in",
  "gte",
  "lte",
  "isEmpty",
  "isNotEmpty"
] as const satisfies readonly FilterOperator[];

const operatorSchema = z.enum(filterOperators);

export const filterRuleSchema = z.object({
  field: z.string().min(1).max(64),
  operator: operatorSchema,
  value: z.unknown().optional()
});

export const filterGroupSchema: z.ZodType<FilterGroupInput> = z.lazy(() =>
  z.object({
    combinator: z.enum(["and", "or"]),
    rules: z.array(z.union([filterRuleSchema, filterGroupSchema])).min(1).max(12)
  })
);

export const filterEnvelopeSchema = z.object({
  filters: filterGroupSchema.optional()
});

type FieldKind = "string" | "number" | "date" | "enum";

export const entityFilterFields: Record<EntityType, Record<string, FieldKind>> = {
  LEAD: {
    firstName: "string",
    lastName: "string",
    companyName: "string",
    email: "string",
    source: "string",
    status: "enum",
    estimatedValue: "number",
    createdAt: "date",
    ownerId: "string"
  },
  CONTACT: {
    firstName: "string",
    lastName: "string",
    companyName: "string",
    email: "string",
    title: "string",
    createdAt: "date",
    ownerId: "string"
  },
  DEAL: {
    name: "string",
    amount: "number",
    status: "enum",
    expectedCloseDate: "date",
    createdAt: "date",
    ownerId: "string",
    pipelineId: "string",
    stageId: "string"
  }
};

const compatibleOperators: Record<FieldKind, FilterOperator[]> = {
  string: ["equals", "notEquals", "contains", "startsWith", "in", "isEmpty", "isNotEmpty"],
  enum: ["equals", "notEquals", "in"],
  number: ["equals", "notEquals", "in", "gte", "lte", "isEmpty", "isNotEmpty"],
  date: ["equals", "notEquals", "gte", "lte", "isEmpty", "isNotEmpty"]
};

export function parseFiltersForEntity(entityType: EntityType, rawFilters: unknown): FilterGroupInput | undefined {
  if (rawFilters === undefined || rawFilters === null || rawFilters === "") {
    return undefined;
  }

  let filterInput: unknown = rawFilters;
  if (typeof rawFilters === "string") {
    try {
      filterInput = JSON.parse(rawFilters);
    } catch {
      throw badRequest("Filters must be valid JSON");
    }
  }

  const parsed = filterGroupSchema.parse(filterInput);
  validateFiltersForEntity(entityType, parsed);
  return parsed;
}

export function validateFiltersForEntity(entityType: EntityType, group: FilterGroupInput) {
  const fields = entityFilterFields[entityType];

  walkRules(group, 0, (rule, depth) => {
    if (depth > 3) {
      throw badRequest("Filters can be nested at most three levels deep");
    }

    const kind = fields[rule.field];
    if (!kind) {
      throw badRequest(`Field '${rule.field}' is not filterable for ${entityType}`);
    }

    if (!compatibleOperators[kind].includes(rule.operator)) {
      throw badRequest(`Operator '${rule.operator}' cannot be used with ${kind} field '${rule.field}'`);
    }

    // ⚠️ SENIOR NOTE: Dynamic filters are capped and allowlisted here before reaching Prisma. Without this,
    // users could build deeply nested unindexed queries that degrade the database for the whole tenant.
    if (rule.operator === "in" && (!Array.isArray(rule.value) || rule.value.length > 50)) {
      throw badRequest("'in' filters require an array of at most 50 values");
    }
  });
}

function walkRules(
  group: FilterGroupInput,
  depth: number,
  onRule: (rule: Extract<FilterGroupInput["rules"][number], { field: string }>, depth: number) => void
) {
  for (const rule of group.rules) {
    if ("rules" in rule) {
      walkRules(rule, depth + 1, onRule);
    } else {
      onRule(rule, depth);
    }
  }
}
