import { EntityType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/http/errors";
import { validateFiltersForEntity } from "@/lib/validation/filterSchemas";

describe("dynamic filter validation", () => {
  it("rejects fields that are not allowlisted for the entity", () => {
    // Why this matters: dynamic filtering is useful, but arbitrary fields can become slow queries or data leaks.
    // This catches bugs where clients send raw Prisma-shaped filters.
    expect(() =>
      validateFiltersForEntity(EntityType.DEAL, {
        combinator: "and",
        rules: [{ field: "email", operator: "contains", value: "buyer@example.com" }]
      })
    ).toThrow(AppError);
  });
});
