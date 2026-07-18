import { EntityType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listActiveRetentionHolds: vi.fn(),
  listPurgeableDeals: vi.fn(),
  listPurgeableContacts: vi.fn(),
  listPurgeableLeads: vi.fn(),
  listRetentionHolds: vi.fn(),
  createRetentionHold: vi.fn(),
  purgeEntityArtifacts: vi.fn(),
  purgeDeals: vi.fn(),
  purgeContacts: vi.fn(),
  purgeLeads: vi.fn(),
  writeAuditLog: vi.fn(),
  logInfo: vi.fn()
}));

vi.mock("@/repositories/retentionRepository", () => ({
  listActiveRetentionHolds: mocks.listActiveRetentionHolds,
  listPurgeableDeals: mocks.listPurgeableDeals,
  listPurgeableContacts: mocks.listPurgeableContacts,
  listPurgeableLeads: mocks.listPurgeableLeads,
  listRetentionHolds: mocks.listRetentionHolds,
  createRetentionHold: mocks.createRetentionHold,
  purgeEntityArtifacts: mocks.purgeEntityArtifacts,
  purgeDeals: mocks.purgeDeals,
  purgeContacts: mocks.purgeContacts,
  purgeLeads: mocks.purgeLeads
}));

vi.mock("@/repositories/auditLogRepository", () => ({
  writeAuditLog: mocks.writeAuditLog
}));

vi.mock("@/lib/observability/logger", () => ({
  logInfo: mocks.logInfo
}));

import { runRetentionPurge } from "@/services/retentionService";
import type { AuthContext } from "@/types/auth";

describe("retention service", () => {
  const ownerContext: AuthContext = {
    userId: "user_owner",
    tenantId: "tenant_acme",
    orgRole: "OWNER",
    platformRole: "USER",
    visibility: "tenant",
    visibleOwnerIds: [],
    visibleTeamIds: []
  };

  beforeEach(() => {
    for (const mock of Object.values(mocks)) {
      mock.mockReset();
    }
  });

  it("returns a dry-run purge plan without deleting anything", async () => {
    // Why this matters: destructive maintenance features should preview candidate impact first. This catches the
    // production bug where a purge endpoint starts deleting data immediately because dry-run handling drifted.
    mocks.listActiveRetentionHolds.mockResolvedValue([]);
    mocks.listPurgeableDeals.mockResolvedValue([{ id: "deal_1" }]);
    mocks.listPurgeableContacts.mockResolvedValue([{ id: "contact_1" }]);
    mocks.listPurgeableLeads.mockResolvedValue([{ id: "lead_1" }]);

    const plan = await runRetentionPurge(ownerContext, {
      olderThanDays: 90,
      limitPerEntity: 100,
      dryRun: true
    });

    expect(plan).toMatchObject({
      dryRun: true,
      deals: ["deal_1"],
      contacts: ["contact_1"],
      leads: ["lead_1"]
    });
    expect(mocks.purgeDeals).not.toHaveBeenCalled();
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });
});
