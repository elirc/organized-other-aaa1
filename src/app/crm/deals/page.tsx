import { DealBoard } from "@/components/crm/DealBoard";
import { PipelineReportPanel } from "@/components/crm/PipelineReportPanel";

export default function DealsPage() {
  return (
    <main className="min-h-screen bg-cloud px-5 py-6">
      <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-[1fr_340px]">
        <DealBoard />
        <PipelineReportPanel />
      </div>
    </main>
  );
}
