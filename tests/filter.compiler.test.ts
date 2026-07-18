import { EntityType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { combineWhere, compileFilterGroup, compileSearch } from "@/lib/filtering/filterCompiler";

describe("filter compiler", () => {
  it("preserves nested AND/OR filter groups", () => {
    // Why this matters: CRM users often combine filters on the same field. This catches bugs where compiling
    // filters into one object causes later rules to overwrite earlier rules.
    const where = compileFilterGroup({
      combinator: "and",
      rules: [
        { field: "status", operator: "equals", value: "OPEN" },
        {
          combinator: "or",
          rules: [
            { field: "amount", operator: "gte", value: 10000 },
            { field: "name", operator: "contains", value: "renewal" }
          ]
        }
      ]
    });

    expect(where).toEqual({
      AND: [
        { status: "OPEN" },
        {
          OR: [
            { amount: { gte: 10000 } },
            { name: { contains: "renewal", mode: "insensitive" } }
          ]
        }
      ]
    });
  });

  it("omits empty search strings instead of creating broad OR queries", () => {
    // Why this matters: empty search terms should not become database OR clauses. This catches performance
    // regressions where every field gets scanned for an empty string.
    expect(compileSearch(EntityType.DEAL, "   ")).toEqual({});
  });

  it("combines tenant and feature clauses without flattening them", () => {
    // Why this matters: tenant scope must remain present when feature filters are added. This catches query
    // composition bugs where one object spread replaces another.
    expect(combineWhere({ tenantId: "tenant_acme" }, { status: "OPEN" })).toEqual({
      AND: [{ tenantId: "tenant_acme" }, { status: "OPEN" }]
    });
  });
});
