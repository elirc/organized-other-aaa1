"use client";

import { Building2, KanbanSquare, UsersRound } from "lucide-react";
import { DealBoard } from "@/components/crm/DealBoard";
import { LeadTable } from "@/components/crm/LeadTable";
import { PipelineReportPanel } from "@/components/crm/PipelineReportPanel";

export function CrmWorkspace() {
  return (
    <main className="min-h-screen bg-cloud">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-ink text-white">
              <Building2 size={21} />
            </div>
            <div>
              <h1 className="text-2xl font-semibold text-ink">Acme Revenue CRM</h1>
              <p className="text-sm text-moss">Tenant: Acme Manufacturing</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm sm:flex">
            <a className="flex items-center gap-2 rounded-md border border-line bg-cloud px-3 py-2 text-ink" href="/crm/leads">
              <UsersRound size={16} />
              Leads
            </a>
            <a className="flex items-center gap-2 rounded-md border border-line bg-cloud px-3 py-2 text-ink" href="/crm/deals">
              <KanbanSquare size={16} />
              Deals
            </a>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-5 px-5 py-6 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-5">
          <LeadTable />
          <DealBoard />
        </div>
        <PipelineReportPanel />
      </div>
    </main>
  );
}
