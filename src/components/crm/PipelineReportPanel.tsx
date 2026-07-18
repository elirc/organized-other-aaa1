"use client";

import { BarChart3 } from "lucide-react";
import { usePipelineReport } from "@/hooks/useDeals";

export function PipelineReportPanel() {
  const report = usePipelineReport();
  const total = (report.data ?? []).reduce((sum, row) => sum + Number(row.openDealAmount), 0);

  return (
    <section className="rounded-lg border border-line bg-white p-5 shadow-panel">
      <div className="mb-4 flex items-center gap-2">
        <BarChart3 className="text-coral" size={18} />
        <h2 className="text-lg font-semibold text-ink">Pipeline Report</h2>
      </div>
      <div className="mb-4 text-3xl font-semibold text-ink">${total.toLocaleString()}</div>
      <div className="grid gap-3">
        {(report.data ?? []).map((row) => (
          <div key={row.stageId} className="grid gap-1">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-ink">{row.stageName}</span>
              <span className="text-moss">{row.openDealCount} deals</span>
            </div>
            <div className="h-2 overflow-hidden rounded-sm bg-cloud">
              <div
                className="h-full bg-coral"
                style={{ width: `${Math.min(100, (Number(row.openDealAmount) / Math.max(total, 1)) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
