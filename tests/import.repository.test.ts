import { EntityType, ImportStatus } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { claimImportJobForWorker, createImportJobWithRows } from "@/repositories/importRepository";
import type { AuthContext } from "@/types/auth";

describe("import repository", () => {
  it("injects tenant and requester when creating import jobs and rows", async () => {
    // Why this matters: import jobs later run in a worker, so the job record must carry trusted tenant and actor
    // identity from the original request.
    const create = vi.fn(async (args: { data: { rows: { create: Array<Record<string, unknown>> } } }) => args);
    const context = {
      userId: "user_owner",
      tenantId: "tenant_acme",
      orgRole: "OWNER",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    await createImportJobWithRows(
      context,
      {
        entityType: EntityType.LEAD,
        sourceFileName: "leads.csv",
        columnMapping: { firstName: "First", lastName: "Last" },
        rows: [{ First: "Maya", Last: "Chen" }]
      },
      { importJob: { create }, importJobRow: {} } as never
    );

    expect(create).toHaveBeenCalled();
    const call = create.mock.calls.at(0);
    if (!call) {
      throw new Error("Expected import job create to be called");
    }
    const data = call[0].data;
    expect(data).toMatchObject({
      tenantId: "tenant_acme",
      requestedById: "user_owner",
      totalRows: 1
    });
    expect(data.rows.create[0]).toMatchObject({ tenantId: "tenant_acme", rowNumber: 1 });
  });

  it("claims queued import jobs with tenant and previous-status guards", async () => {
    // Why this matters: if two workers can both flip the same row to RUNNING, the import can create duplicate
    // leads. This test checks the repository-level claim contract instead of hoping concurrency never happens.
    const updateMany = vi.fn(async (_args: { where: unknown; data: unknown }) => ({ count: 1 }));
    const findFirst = vi.fn(async () => ({ id: "job_123", tenantId: "tenant_acme", status: ImportStatus.RUNNING }));

    await claimImportJobForWorker(
      "tenant_acme",
      "job_123",
      { importJob: { updateMany, findFirst }, importJobRow: {} } as never
    );

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "job_123", tenantId: "tenant_acme", status: ImportStatus.QUEUED },
      data: { status: ImportStatus.RUNNING, error: null }
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "job_123", tenantId: "tenant_acme" },
      include: { rows: { orderBy: { rowNumber: "asc" } } }
    });
  });
});
