/*
 * What this file does:
 * Contains small domain-facing DTO types that are stable across UI, services, and tests.
 * What calls it:
 * Validation schemas, repositories, services, hooks, and docs reference these shapes.
 * What it calls:
 * Prisma enum types for shared domain vocabulary.
 * Junior gotcha:
 * Reusing raw Prisma models everywhere makes future API changes harder and leaks database concerns.
 */

import type { EntityType } from "@prisma/client";

export type SortDirection = "asc" | "desc";

export type PageInput = {
  page: number;
  pageSize: number;
};

export type SortInput = {
  field: string;
  direction: SortDirection;
};

export type ListQueryInput = {
  entityType: EntityType;
  search?: string;
  filters?: FilterGroupInput;
  page: number;
  pageSize: number;
  sort?: SortInput;
};

export type FilterOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "startsWith"
  | "in"
  | "gte"
  | "lte"
  | "isEmpty"
  | "isNotEmpty";

export type FilterRuleInput = {
  field: string;
  operator: FilterOperator;
  value?: unknown;
};

export type FilterGroupInput = {
  combinator: "and" | "or";
  rules: Array<FilterRuleInput | FilterGroupInput>;
};

export type PipelineReportRow = {
  stageId: string;
  stageName: string;
  sortOrder: number;
  openDealCount: number;
  openDealAmount: string;
  weightedAmount: string;
};

// ⚠️ SENIOR NOTE: Report DTO amounts are strings because Prisma Decimal is not JSON-serializable
// in the same way across clients. Serializing at the service boundary avoids UI surprises.
