/*
 * What this file does:
 * Owns forecast report application logic.
 * What calls it:
 * `src/app/api/reports/forecast/route.ts`.
 * What it calls:
 * `src/repositories/forecastRepository.ts`.
 * Junior gotcha:
 * Forecasts should not silently widen visibility beyond deal list visibility.
 */

import { forecastSummary as forecastSummaryRepository } from "@/repositories/forecastRepository";
import type { AuthContext } from "@/types/auth";

export async function forecastSummary(context: AuthContext, input: { periodStart: Date; periodEnd: Date }) {
  // ⚠️ SENIOR NOTE: This report uses repository visibility, so managers see team scope and reps see owned scope.
  return forecastSummaryRepository(context, input);
}
