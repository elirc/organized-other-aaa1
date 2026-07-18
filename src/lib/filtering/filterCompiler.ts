/*
 * What this file does:
 * Converts validated CRM filter groups into Prisma where clauses and search clauses.
 * What calls it:
 * Lead, contact, deal, report, and export repositories.
 * What it calls:
 * `src/lib/validation/filterSchemas.ts` for searchable/filterable field metadata.
 * Junior gotcha:
 * Compiling filters before validation can let arbitrary client input become a database query.
 */

import { EntityType } from "@prisma/client";
import type { FilterGroupInput, FilterRuleInput } from "@/types/domain";

type PrismaWhere = Record<string, unknown>;

const searchFields: Record<EntityType, string[]> = {
  LEAD: ["firstName", "lastName", "companyName", "email"],
  CONTACT: ["firstName", "lastName", "companyName", "email"],
  DEAL: ["name"]
};

export function compileFilterGroup(group?: FilterGroupInput): PrismaWhere {
  if (!group) {
    return {};
  }

  const compiledRules = group.rules.map((rule) =>
    "rules" in rule ? compileFilterGroup(rule) : compileFilterRule(rule)
  );

  // ⚠️ SENIOR NOTE: We emit explicit AND/OR groups instead of mutating a shared object. That keeps nested
  // filter behavior predictable and prevents one filter overwriting another on the same field.
  return group.combinator === "and" ? { AND: compiledRules } : { OR: compiledRules };
}

export function compileFilterRule(rule: FilterRuleInput): PrismaWhere {
  switch (rule.operator) {
    case "equals":
      return { [rule.field]: rule.value };
    case "notEquals":
      return { [rule.field]: { not: rule.value } };
    case "contains":
      return { [rule.field]: { contains: String(rule.value ?? ""), mode: "insensitive" } };
    case "startsWith":
      return { [rule.field]: { startsWith: String(rule.value ?? ""), mode: "insensitive" } };
    case "in":
      return { [rule.field]: { in: rule.value } };
    case "gte":
      return { [rule.field]: { gte: rule.value } };
    case "lte":
      return { [rule.field]: { lte: rule.value } };
    case "isEmpty":
      return { [rule.field]: null };
    case "isNotEmpty":
      return { [rule.field]: { not: null } };
  }
}

export function compileSearch(entityType: EntityType, search?: string): PrismaWhere {
  const trimmed = search?.trim();
  if (!trimmed) {
    return {};
  }

  return {
    OR: searchFields[entityType].map((field) => ({
      [field]: { contains: trimmed, mode: "insensitive" }
    }))
  };
}

export function combineWhere(...clauses: PrismaWhere[]): PrismaWhere {
  const usefulClauses = clauses.filter((clause) => Object.keys(clause).length > 0);
  if (usefulClauses.length === 0) {
    return {};
  }

  if (usefulClauses.length === 1) {
    return usefulClauses[0];
  }

  return { AND: usefulClauses };
}
