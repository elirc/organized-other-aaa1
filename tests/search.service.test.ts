import { EntityType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  searchDocuments: vi.fn(),
  findLeadById: vi.fn(),
  findContactForAccess: vi.fn(),
  findDealForAccess: vi.fn()
}));

vi.mock("@/repositories/searchRepository", () => ({
  searchDocuments: mocks.searchDocuments,
  upsertSearchDocument: vi.fn(),
  markSearchDocumentDeleted: vi.fn()
}));

vi.mock("@/repositories/leadRepository", () => ({
  findLeadById: mocks.findLeadById
}));

vi.mock("@/repositories/contactRepository", () => ({
  findContactForAccess: mocks.findContactForAccess
}));

vi.mock("@/repositories/dealRepository", () => ({
  findDealForAccess: mocks.findDealForAccess
}));

import { searchEntities } from "@/services/searchIndexService";
import type { AuthContext } from "@/types/auth";

describe("search index service", () => {
  const repContext: AuthContext = {
    userId: "user_rep",
    tenantId: "tenant_acme",
    orgRole: "SALES_REP",
    platformRole: "USER",
    visibility: "owned",
    visibleOwnerIds: ["user_rep"],
    visibleTeamIds: []
  };

  beforeEach(() => {
    mocks.searchDocuments.mockReset();
    mocks.findLeadById.mockReset();
    mocks.findContactForAccess.mockReset();
    mocks.findDealForAccess.mockReset();
  });

  it("drops stale or now-inaccessible search documents during hydration", async () => {
    // Why this matters: read models go stale. This catches the data-leak bug where a search hit is returned
    // even though the underlying record is deleted, moved, or no longer visible to the caller.
    mocks.searchDocuments.mockResolvedValue([
      { entityType: EntityType.LEAD, entityId: "lead_visible", title: "Visible Lead", subtitle: null, status: "NEW" },
      { entityType: EntityType.DEAL, entityId: "deal_hidden", title: "Hidden Deal", subtitle: null, status: "OPEN" }
    ]);
    mocks.findLeadById.mockResolvedValue({ id: "lead_visible", firstName: "Maya", lastName: "Chen" });
    mocks.findDealForAccess.mockResolvedValue(null);

    const results = await searchEntities(repContext, { query: "maya", limit: 10 });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      entityType: EntityType.LEAD,
      entityId: "lead_visible",
      title: "Visible Lead"
    });
  });
});
