import { ExportStatus } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { claimExportJobForWorker, findExportJob, updateExportJobStatus } from "@/repositories/exportRepository";
import type { AuthContext } from "@/types/auth";

describe("export repository tenant scoping", () => {
  it("scopes export job polling by tenantId", async () => {
    // Why this matters: export status endpoints can reveal whether another tenant has a job ID. This catches
    // direct-ID lookup regressions in polling and download flows.
    const findFirst = vi.fn(async (_args: { where: unknown }) => null);
    const context = {
      userId: "user_owner",
      tenantId: "tenant_acme",
      orgRole: "OWNER",
      platformRole: "USER",
      visibility: "tenant",
      visibleOwnerIds: [],
      visibleTeamIds: []
    } satisfies AuthContext;

    await findExportJob(context, "job_123", { exportJob: { findFirst } } as never);

    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "job_123", tenantId: "tenant_acme" }
    });
  });

  it("scopes background export status updates by tenantId", async () => {
    // Why this matters: workers run outside the original HTTP request. This catches bugs where a retry updates
    // a job from another tenant because only the job ID matched.
    const updateMany = vi.fn(async (_args: { where: unknown; data: unknown }) => ({ count: 1 }));

    await updateExportJobStatus(
      "tenant_acme",
      "job_123",
      { status: ExportStatus.COMPLETED, downloadUrl: "/download.csv" },
      { exportJob: { updateMany } } as never
    );

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "job_123", tenantId: "tenant_acme" },
      data: { status: ExportStatus.COMPLETED, downloadUrl: "/download.csv" }
    });
  });

  it("claims queued export jobs before a worker starts generating CSV", async () => {
    // Why this matters: claim semantics are the difference between one export file and two workers both doing
    // the same expensive read. This catches the race at the repository boundary.
    const updateMany = vi.fn(async (_args: { where: unknown; data: unknown }) => ({ count: 1 }));
    const findFirst = vi.fn(async () => ({ id: "job_123", tenantId: "tenant_acme", status: ExportStatus.RUNNING }));

    await claimExportJobForWorker("tenant_acme", "job_123", { exportJob: { updateMany, findFirst } } as never);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "job_123", tenantId: "tenant_acme", status: ExportStatus.QUEUED },
      data: { status: ExportStatus.RUNNING, error: null }
    });
  });
});
