/*
 * What this file does:
 * Fetches and creates leads from React components using React Query.
 * What calls it:
 * `src/components/crm/LeadTable.tsx` and `src/components/crm/CreateLeadForm.tsx`.
 * What it calls:
 * `src/hooks/apiClient.ts`.
 * Junior gotcha:
 * Hooks should not duplicate permission or validation rules that the API already enforces.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/hooks/apiClient";

export type LeadListParams = {
  search?: string;
  status?: string;
};

export function useLeads(params: LeadListParams) {
  const searchParams = new URLSearchParams();
  if (params.search) {
    searchParams.set("search", params.search);
  }
  if (params.status) {
    searchParams.set(
      "filters",
      JSON.stringify({
        combinator: "and",
        rules: [{ field: "status", operator: "equals", value: params.status }]
      })
    );
  }

  return useQuery({
    queryKey: ["leads", params],
    queryFn: () => apiFetch<{ items: Array<Record<string, unknown>>; total: number }>(`/api/leads?${searchParams}`)
  });
}

export function useCreateLead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      firstName: string;
      lastName: string;
      email?: string;
      companyName?: string;
      estimatedValue?: number;
    }) =>
      apiFetch("/api/leads", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leads"] });
    }
  });
}
