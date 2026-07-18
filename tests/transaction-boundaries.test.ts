import { DomainEventType, EntityType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = { tx: true };

const prismaMock = vi.hoisted(() => ({
  $transaction: vi.fn(async (callback: (txArg: typeof tx) => unknown) => callback(tx))
}));

const leadMocks = vi.hoisted(() => ({
  createLead: vi.fn(),
  writeAuditLog: vi.fn(),
  emitDomainEvent: vi.fn(),
  resolveAssignableOwner: vi.fn()
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: prismaMock
}));

vi.mock("@/repositories/leadRepository", () => ({
  createLead: leadMocks.createLead,
  listLeads: vi.fn(),
  findLeadById: vi.fn(),
  softDeleteLead: vi.fn()
}));

vi.mock("@/repositories/auditLogRepository", () => ({
  writeAuditLog: leadMocks.writeAuditLog
}));

vi.mock("@/services/domainEventService", () => ({
  emitDomainEvent: leadMocks.emitDomainEvent
}));

vi.mock("@/services/ownershipService", () => ({
  resolveAssignableOwner: leadMocks.resolveAssignableOwner
}));

const duplicateMocks = vi.hoisted(() => ({
  assertEntityWriteAccess: vi.fn(),
  mergeContacts: vi.fn()
}));

vi.mock("@/services/entityAccessService", () => ({
  assertEntityWriteAccess: duplicateMocks.assertEntityWriteAccess
}));

vi.mock("@/repositories/recordMergeRepository", () => ({
  mergeContacts: duplicateMocks.mergeContacts
}));

import { mergeRecords } from "@/services/duplicateService";
import { createLead } from "@/services/leadService";
import type { AuthContext } from "@/types/auth";

describe("transaction boundaries", () => {
  const context = {
    userId: "owner_1",
    tenantId: "tenant_acme",
    orgRole: "OWNER",
    platformRole: "USER",
    visibility: "tenant",
    visibleOwnerIds: [],
    visibleTeamIds: []
  } satisfies AuthContext;

  beforeEach(() => {
    vi.clearAllMocks();
    leadMocks.resolveAssignableOwner.mockResolvedValue("owner_1");
    leadMocks.createLead.mockResolvedValue({ id: "lead_1", source: "web" });
    leadMocks.writeAuditLog.mockResolvedValue(undefined);
    leadMocks.emitDomainEvent.mockResolvedValue(undefined);
    duplicateMocks.assertEntityWriteAccess.mockResolvedValue(undefined);
    duplicateMocks.mergeContacts.mockResolvedValue({
      merge: { id: "merge_1" },
      source: { id: "contact_source" },
      target: { id: "contact_target" },
      moved: { deals: 0, activities: 0, notes: 0, conversions: 1, shares: 0 }
    });
  });

  it("creates leads inside one transaction with audit and outbox writes on the same tx", async () => {
    // Why this matters: the lead row, audit row, and outbox row are all internal state. This catches a partial
    // write where a lead exists but the compliance and async workflow records do not.
    await createLead(context, {
      firstName: "Maya",
      lastName: "Chen",
      source: "web"
    });

    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(leadMocks.createLead).toHaveBeenCalledWith(
      context,
      expect.objectContaining({ firstName: "Maya", lastName: "Chen", ownerId: "owner_1" }),
      tx
    );
    expect(leadMocks.writeAuditLog).toHaveBeenCalledWith(
      context,
      expect.objectContaining({ action: "lead.created", entityType: EntityType.LEAD, entityId: "lead_1" }),
      tx
    );
    expect(leadMocks.emitDomainEvent).toHaveBeenCalledWith(
      context,
      expect.objectContaining({
        eventType: DomainEventType.LEAD_CREATED,
        aggregateType: EntityType.LEAD,
        aggregateId: "lead_1"
      }),
      tx
    );
  });

  it("keeps merge movement, audit, and outbox writes inside one transaction", async () => {
    // Why this matters: contact merge is destructive. This catches the case where child records move and the
    // request returns, but the audit or outbox step fails after the transaction already committed.
    await mergeRecords(context, {
      entityType: EntityType.CONTACT,
      sourceEntityId: "contact_source",
      targetEntityId: "contact_target",
      fieldStrategy: { preferSourceFields: [] }
    });

    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(duplicateMocks.mergeContacts).toHaveBeenCalledWith(
      context,
      expect.objectContaining({
        sourceEntityId: "contact_source",
        targetEntityId: "contact_target"
      }),
      tx
    );
    expect(leadMocks.writeAuditLog).toHaveBeenCalledWith(
      context,
      expect.objectContaining({ action: "record.merged", entityType: EntityType.CONTACT, entityId: "contact_target" }),
      tx
    );
    expect(leadMocks.emitDomainEvent).toHaveBeenCalledWith(
      context,
      expect.objectContaining({
        eventType: DomainEventType.RECORD_MERGED,
        aggregateType: EntityType.CONTACT,
        aggregateId: "contact_target"
      }),
      tx
    );
  });
});
