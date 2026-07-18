/*
 * What this file does:
 * Owns read access to tenant pipeline configuration.
 * What calls it:
 * `src/app/api/pipelines/route.ts` and deal creation UI.
 * What it calls:
 * `src/repositories/pipelineRepository.ts`.
 * Junior gotcha:
 * Treating pipelines as global config causes one tenant's sales workflow to appear in another tenant.
 */

import { listPipelines as listPipelineRecords } from "@/repositories/pipelineRepository";
import type { AuthContext } from "@/types/auth";

export async function listPipelines(context: AuthContext) {
  // ⚠️ SENIOR NOTE: Pipeline reads are tenant-scoped in the repository, not filtered client-side.
  return listPipelineRecords(context);
}
