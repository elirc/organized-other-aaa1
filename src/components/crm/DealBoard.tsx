"use client";

import { ArrowRight, Download } from "lucide-react";
import { useCreateDealExport, useDeals, useMoveDealStage, usePipelines } from "@/hooks/useDeals";

export function DealBoard() {
  const deals = useDeals();
  const pipelines = usePipelines();
  const moveDeal = useMoveDealStage();
  const exportDeals = useCreateDealExport();
  const stages = ((pipelines.data?.[0]?.stages as Array<Record<string, unknown>> | undefined) ?? []).sort(
    (a, b) => Number(a.sortOrder) - Number(b.sortOrder)
  );

  return (
    <section className="rounded-lg border border-line bg-white shadow-panel">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold text-ink">Deals</h2>
          <p className="text-sm text-moss">{deals.data?.total ?? 0} records</p>
        </div>
        <button
          className="flex h-10 w-10 items-center justify-center rounded-md border border-line bg-cloud text-ink disabled:opacity-50"
          type="button"
          title="Export deals"
          disabled={exportDeals.isPending}
          onClick={() => exportDeals.mutate()}
        >
          <Download size={17} />
        </button>
      </div>
      <div className="grid gap-3 overflow-x-auto p-4 md:grid-cols-4">
        {stages.map((stage) => {
          const stageDeals = (deals.data?.items ?? []).filter((deal) => deal.stageId === stage.id);

          return (
            <div key={String(stage.id)} className="min-h-48 rounded-lg border border-line bg-cloud">
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <h3 className="text-sm font-semibold text-ink">{String(stage.name)}</h3>
                <span className="text-xs font-semibold text-moss">{stageDeals.length}</span>
              </div>
              <div className="grid gap-2 p-2">
                {stageDeals.map((deal) => {
                  const currentIndex = stages.findIndex((candidate) => candidate.id === deal.stageId);
                  const nextStage = stages[currentIndex + 1];

                  return (
                    <article key={String(deal.id)} className="rounded-md border border-line bg-white p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-ink">{String(deal.name)}</h4>
                          <p className="text-xs text-moss">${String(deal.amount)} · {String(deal.status)}</p>
                        </div>
                        {nextStage ? (
                          <button
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-jade text-white disabled:opacity-50"
                            type="button"
                            title="Move to next stage"
                            disabled={moveDeal.isPending}
                            onClick={() => moveDeal.mutate({ dealId: String(deal.id), stageId: String(nextStage.id) })}
                          >
                            <ArrowRight size={15} />
                          </button>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
