import { CustomFieldType, EntityType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { createCustomFieldDefinitionSchema } from "@/lib/validation/customFieldSchemas";

describe("custom field validation", () => {
  it("rejects select definitions without configured options", () => {
    // Why this matters: select custom fields only work if every value is constrained. This catches a config bug
    // that would later make filtering and reporting ambiguous.
    expect(() =>
      createCustomFieldDefinitionSchema.parse({
        entityType: EntityType.DEAL,
        key: "priority",
        label: "Priority",
        type: CustomFieldType.SELECT,
        options: []
      })
    ).toThrow();
  });
});
