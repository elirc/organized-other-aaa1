/*
 * What this file does:
 * Reads pipelines and stages with tenant scoping.
 * What calls it:
 * `src/services/dealService.ts`, `src/services/reportService.ts`, and API routes.
 * What it calls:
 * Prisma Client and tenant scope helpers.
 * Junior gotcha:
 * A stage ID is not enough; services must check that the stage belongs to the deal's pipeline and tenant.
 */

import { prisma } from "@/lib/db/prisma";
import { tenantScope } from "@/lib/tenant/scope";
import type { AuthContext } from "@/types/auth";

type PipelineDb = Pick<typeof prisma, "pipeline" | "pipelineStage">;

export async function listPipelines(context: AuthContext, db: PipelineDb = prisma) {
  return db.pipeline.findMany({
    where: {
      // Tenant scoping decision: pipelines are tenant configuration, not global workflow definitions.
      ...tenantScope(context)
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      stages: { orderBy: { sortOrder: "asc" } }
    }
  });
}

export async function findStageInTenant(context: AuthContext, stageId: string, db: PipelineDb = prisma) {
  return db.pipelineStage.findFirst({
    where: {
      id: stageId,
      // Tenant scoping decision: stage moves must not allow a stage from another tenant's pipeline.
      ...tenantScope(context)
    },
    include: {
      pipeline: { select: { id: true, name: true } }
    }
  });
}

export async function findPipelineInTenant(context: AuthContext, pipelineId: string, db: PipelineDb = prisma) {
  return db.pipeline.findFirst({
    where: {
      id: pipelineId,
      // Tenant scoping decision: deal creation verifies the selected pipeline belongs to the active tenant.
      ...tenantScope(context)
    },
    include: { stages: { orderBy: { sortOrder: "asc" } } }
  });
}

// ⚠️ SENIOR NOTE: Pipeline stages carry tenantId redundantly even though they belong to a tenant-scoped
// pipeline. That redundancy makes direct stage lookups safely scoped without a join.
