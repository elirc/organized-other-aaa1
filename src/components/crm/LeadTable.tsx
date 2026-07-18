"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { useLeads } from "@/hooks/useLeads";
import { CreateLeadForm } from "@/components/crm/CreateLeadForm";

export function LeadTable() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const leads = useLeads({ search, status });

  return (
    <section className="overflow-hidden rounded-lg border border-line bg-white shadow-panel">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-ink">Leads</h2>
          <p className="text-sm text-moss">{leads.data?.total ?? 0} records</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 text-moss" size={16} />
            <input
              className="h-10 w-full rounded-md border border-line bg-cloud pl-9 pr-3 text-sm outline-none focus:border-jade sm:w-64"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search"
            />
          </label>
          <select
            className="h-10 rounded-md border border-line bg-cloud px-3 text-sm outline-none focus:border-jade"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="NEW">New</option>
            <option value="WORKING">Working</option>
            <option value="QUALIFIED">Qualified</option>
            <option value="DISQUALIFIED">Disqualified</option>
            <option value="CONVERTED">Converted</option>
          </select>
        </div>
      </div>
      <CreateLeadForm />
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="bg-cloud text-xs uppercase tracking-normal text-moss">
            <tr>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Company</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Value</th>
            </tr>
          </thead>
          <tbody>
            {(leads.data?.items ?? []).map((lead) => (
              <tr key={String(lead.id)} className="border-t border-line">
                <td className="px-5 py-3 font-medium text-ink">
                  {String(lead.firstName)} {String(lead.lastName)}
                </td>
                <td className="px-5 py-3 text-moss">{String(lead.companyName ?? "")}</td>
                <td className="px-5 py-3 text-moss">{String(lead.email ?? "")}</td>
                <td className="px-5 py-3">
                  <span className="rounded-md bg-cloud px-2 py-1 text-xs font-semibold text-jade">
                    {String(lead.status)}
                  </span>
                </td>
                <td className="px-5 py-3 text-right font-medium text-ink">${String(lead.estimatedValue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
