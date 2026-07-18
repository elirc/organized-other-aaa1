/*
 * What this file does:
 * Provides a small browser API client with demo auth headers for the local CRM workspace.
 * What calls it:
 * React Query hooks in `src/hooks/useLeads.ts`, `useDeals.ts`, and related hooks.
 * What it calls:
 * Browser `fetch`.
 * Junior gotcha:
 * Demo headers are not auth architecture; real auth still lives in `src/lib/auth/session.ts`.
 */

const demoHeaders = {
  authorization: "Bearer demo-owner-token",
  "x-tenant-id": "tenant_acme"
};

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...demoHeaders,
      "content-type": "application/json",
      ...init?.headers
    }
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error?.message ?? "Request failed");
  }

  // ⚠️ SENIOR NOTE: The API response envelope is unwrapped here so components do not learn transport details.
  return payload.data as T;
}
