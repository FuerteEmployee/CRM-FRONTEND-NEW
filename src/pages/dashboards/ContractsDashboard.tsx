// Contracts Dashboard: /admin/contracts/dashboard (the list stays at /admin/contracts).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function ContractsDashboard() {
  return (
    <ModuleDashboard
      title="Contracts Dashboard"
      listUrl="/admin/contracts"
      filterKey="contracts"
      queryKey="contracts"
      dateField="Start date"
      fetcher={moduleDashboardService.contracts}
      rowHref={(row) => `/admin/contracts/view/${row.id}`}
    />
  );
}
