// Proposals dashboard: /admin/proposals/dashboard (the list stays at /admin/proposals).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { salesService } from "@/api/services/sales.service";

export default function ProposalsDashboard() {
  return (
    <ModuleDashboard
      title="Proposals Dashboard"
      listUrl="/admin/proposals"
      filterKey="proposals"
      queryKey="proposals"
      dateField="Proposal date"
      fetcher={salesService.getProposalsDashboard}
    />
  );
}
