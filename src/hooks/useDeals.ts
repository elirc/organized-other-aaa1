/*
 * What this file does:
 * Fetches deals, pipelines, reports, exports, and stage mutations from React components.
 * What calls it:
 * `src/components/crm/DealBoard.tsx`, `PipelineReportPanel.tsx`, and export buttons.
 * What it calls:
 * `src/hooks/apiClient.ts`.
 * Junior gotcha:
 * UI code can request a stage move, but the service decides whether that transition is valid.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/hooks/apiClient";

export function useDeals() {
  return useQuery({
    queryKey: ["deals"],
    queryFn: () => apiFetch<{ items: Array<Record<string, unknown>>; total: number }>("/api/deals?pageSize=100")
  });
}

export function usePipelines() {
  return useQuery({
    queryKey: ["pipelines"],
    queryFn: () => apiFetch<Array<Record<string, unknown>>>("/api/pipelines")
  });
}

export function usePipelineReport() {
  return useQuery({
    queryKey: ["pipeline-report"],
    queryFn: () =>
      apiFetch<Array<{ stageId: string; stageName: string; openDealCount: number; openDealAmount: string }>>(
        "/api/reports/pipeline"
      )
  });
}

export function useMoveDealStage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { dealId: string; stageId: string }) =>
      apiFetch(`/api/deals/${input.dealId}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ stageId: input.stageId })
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["deals"] });
      void queryClient.invalidateQueries({ queryKey: ["pipeline-report"] });
    }
  });
}

export function useCreateDealExport() {
  return useMutation({
    mutationFn: () =>
      apiFetch("/api/exports/deals", {
        method: "POST",
        body: JSON.stringify({})
      })
  });
}
