import { EntityType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { mergeRecordsSchema } from "@/lib/validation/duplicateSchemas";
import { normalizePhone, scoreCandidate } from "@/services/duplicateService";

describe("duplicate detection and merge", () => {
  it("scores exact email and normalized phone matches higher than soft matches", () => {
    // Why this matters: duplicate detection should be explainable. This catches regressions where the UI
    // receives a mystery score with no reasons a human reviewer can inspect.
    const input = {
      entityType: EntityType.CONTACT,
      email: "maya@nova.example",
      phone: normalizePhone("(555) 010-2000"),
      companyName: "Nova",
      name: "Maya"
    };

    const result = scoreCandidate(input, {
      id: "contact_1",
      email: "maya@nova.example",
      phone: "5550102000",
      companyName: "Nova Industrial",
      firstName: "Maya",
      lastName: "Chen"
    });

    expect(result.score).toBe(100);
    expect(result.reasons).toEqual(["EMAIL_EXACT", "PHONE_EXACT", "COMPANY_SIMILAR", "NAME_SIMILAR"]);
  });

  it("keeps the destructive merge command scoped to supported entity types", () => {
    // Why this matters: merge support should expand deliberately. This catches accidental generic merges for
    // leads/deals before the child-record movement rules exist.
    expect(() =>
      mergeRecordsSchema.parse({
        entityType: EntityType.LEAD,
        sourceEntityId: "lead_source",
        targetEntityId: "lead_target"
      })
    ).toThrow();
  });
});
