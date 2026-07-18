import { EntityType, RecordShareAccess } from "@prisma/client";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/types/auth";

const mocks = vi.hoisted(() => ({
  getSessionContext: vi.fn(),
  shareRecord: vi.fn(),
  getRecordShares: vi.fn()
}));

vi.mock("@/lib/auth/session", () => ({
  getSessionContext: mocks.getSessionContext
}));

vi.mock("@/services/recordShareService", () => ({
  shareRecord: mocks.shareRecord,
  getRecordShares: mocks.getRecordShares
}));

import { POST as postRecordShare } from "@/app/api/record-shares/route";

describe("route integration boundaries", () => {
  const ownerContext = {
    userId: "owner_1",
    tenantId: "tenant_acme",
    orgRole: "OWNER",
    platformRole: "USER",
    visibility: "tenant",
    visibleOwnerIds: [],
    visibleTeamIds: []
  } satisfies AuthContext;

  beforeEach(() => {
    mocks.getSessionContext.mockResolvedValue(ownerContext);
    mocks.shareRecord.mockReset();
    mocks.getRecordShares.mockReset();
  });

  it("runs auth, validation, and service delegation for record share POST", async () => {
    // Why this matters: unit-testing a service is not enough. This catches route bugs where a handler forgets
    // `withAuth()`, parses the wrong body shape, or returns the wrong status contract.
    mocks.shareRecord.mockResolvedValue({ id: "share_1" });
    const request = new Request("http://localhost/api/record-shares", {
      method: "POST",
      headers: { authorization: "Bearer token", "x-tenant-id": "tenant_acme" },
      body: JSON.stringify({
        entityType: EntityType.DEAL,
        entityId: "deal_1",
        sharedWithUserId: "rep_2",
        access: RecordShareAccess.READ
      })
    }) as NextRequest;

    const response = await postRecordShare(request);

    expect(response.status).toBe(201);
    expect(mocks.shareRecord).toHaveBeenCalledWith(ownerContext, {
      entityType: EntityType.DEAL,
      entityId: "deal_1",
      sharedWithUserId: "rep_2",
      access: RecordShareAccess.READ
    });
  });

  it("returns 400 when route-level Zod validation rejects ambiguous share recipients", async () => {
    // Why this matters: this verifies invalid input is rejected before service code runs, which keeps service
    // logic focused on tenant membership and write-access checks.
    const request = new Request("http://localhost/api/record-shares", {
      method: "POST",
      headers: { authorization: "Bearer token", "x-tenant-id": "tenant_acme" },
      body: JSON.stringify({
        entityType: EntityType.DEAL,
        entityId: "deal_1",
        sharedWithUserId: "rep_2",
        sharedWithTeamId: "team_1"
      })
    }) as NextRequest;

    const response = await postRecordShare(request);

    expect(response.status).toBe(400);
    expect(mocks.shareRecord).not.toHaveBeenCalled();
  });
});
