import { describe, expect, it } from "vitest";
import { serializeDeal } from "@/lib/serializers/dealSerializer";
import { serializeLead } from "@/lib/serializers/leadSerializer";
import type { AuthContext } from "@/types/auth";

describe("field-level serializers", () => {
  const readOnlyContext: AuthContext = {
    userId: "reader_1",
    tenantId: "tenant_acme",
    orgRole: "READ_ONLY",
    platformRole: "USER",
    visibility: "tenant",
    visibleOwnerIds: [],
    visibleTeamIds: []
  };

  it("masks sensitive lead fields for read-only users", () => {
    // Why this matters: field-level auth bugs often survive because route-level permissions still look correct.
    // This catches the production bug where a read-only role can still fetch emails, phones, or values via API.
    const lead = serializeLead(readOnlyContext, {
      id: "lead_1",
      firstName: "Maya",
      lastName: "Chen",
      email: "maya@example.com",
      phone: "5551112222",
      estimatedValue: "95000"
    });

    expect(lead.email).toBeNull();
    expect(lead.phone).toBeNull();
    expect(lead.estimatedValue).toBeNull();
  });

  it("masks sensitive deal and nested contact fields for read-only users", () => {
    // Why this matters: nested payloads are where field-level security often leaks back in after the top-level
    // serializer was correctly implemented.
    const deal = serializeDeal(readOnlyContext, {
      id: "deal_1",
      name: "Expansion",
      amount: "125000",
      forecastCategory: "COMMIT",
      expectedCloseDate: "2026-07-01",
      contact: {
        id: "contact_1",
        firstName: "Maya",
        lastName: "Chen",
        email: "maya@example.com",
        phone: "5551112222"
      }
    });

    expect(deal.amount).toBeNull();
    expect(deal.forecastCategory).toBeNull();
    expect(deal.expectedCloseDate).toBeNull();
    expect((deal.contact as { email: null; phone: null }).email).toBeNull();
    expect((deal.contact as { email: null; phone: null }).phone).toBeNull();
  });
});
