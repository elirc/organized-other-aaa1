import { EntityType, ImportStatus } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  claimImportJobForWorker: vi.fn(),
  listQueuedImportJobs: vi.fn(),
  updateImportJobStatus: vi.fn(),
  updateImportRowStatus: vi.fn(),
  createLead: vi.fn(),
  emitDomainEvent: vi.fn()
}));

vi.mock("@/repositories/importRepository", () => ({
  claimImportJobForWorker: mocks.claimImportJobForWorker,
  findImportJobForWorker: vi.fn(),
  listQueuedImportJobs: mocks.listQueuedImportJobs,
  updateImportJobStatus: mocks.updateImportJobStatus,
  updateImportRowStatus: mocks.updateImportRowStatus
}));

vi.mock("@/services/leadService", () => ({
  createLead: mocks.createLead
}));

vi.mock("@/services/domainEventService", () => ({
  emitDomainEvent: mocks.emitDomainEvent
}));

import { processImportJob } from "@/lib/jobs/importQueue";
import type { AuthContext } from "@/types/auth";

describe("import worker reliability", () => {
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
  });

  it("keeps the completed import status even when the completion event cannot be queued", async () => {
    // Why this matters: row processing is the source of truth. If the event write fails afterward, the worker
    // must not rewrite a truthful COMPLETED status into FAILED and confuse operators into retrying the whole job.
    mocks.claimImportJobForWorker.mockResolvedValue({
      id: "job_123",
      tenantId: "tenant_acme",
      requestedById: "owner_1",
      entityType: EntityType.LEAD,
      columnMapping: { firstName: "First", lastName: "Last" },
      rows: [{ id: "row_1", rawData: { First: "Maya", Last: "Chen" } }]
    });
    mocks.createLead.mockResolvedValue({ id: "lead_1" });
    mocks.emitDomainEvent.mockRejectedValue(new Error("outbox write failed"));

    const result = await processImportJob(context, "job_123");

    expect(result).toMatchObject({
      processedRows: 1,
      successRows: 1,
      failedRows: 0,
      status: ImportStatus.COMPLETED
    });
    expect(mocks.updateImportJobStatus).toHaveBeenNthCalledWith(
      1,
      "tenant_acme",
      "job_123",
      expect.objectContaining({
        status: ImportStatus.COMPLETED,
        processedRows: 1,
        successRows: 1,
        failedRows: 0
      })
    );
    expect(mocks.updateImportJobStatus).toHaveBeenNthCalledWith(
      2,
      "tenant_acme",
      "job_123",
      expect.objectContaining({
        status: ImportStatus.COMPLETED,
        error: expect.stringContaining("Completion event was not queued")
      })
    );
  });
});
