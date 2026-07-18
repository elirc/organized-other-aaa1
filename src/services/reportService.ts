/*
 * What this file does:
 * Owns CRM report application logic.
 * What calls it:
 * `src/app/api/reports/pipeline/route.ts`.
 * What it calls:
 * `src/repositories/reportRepository.ts`.
 * Junior gotcha:
 * Reports should use the same visibility rules as list pages unless the product explicitly says otherwise.
 */

import { pipelineReport as pipelineReportRepository } from "@/repositories/reportRepository";
import type { AuthContext } from "@/types/auth";
import type { FilterGroupInput } from "@/types/domain";

export async function pipelineReport(
  context: AuthContext,
  input: { pipelineId?: string; search?: string; filters?: FilterGroupInput }
) {
  // ⚠️ SENIOR NOTE: This service intentionally does not widen access for managers beyond repository visibility.
  // If executive reporting ever needs broader rules, add a new permission and document it.
  return pipelineReportRepository(context, input);
}
