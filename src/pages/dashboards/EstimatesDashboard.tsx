// Estimates dashboard: /admin/estimates/dashboard (the list stays at /admin/estimates).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { estimateService } from "@/api/services/estimate.service";

export default function EstimatesDashboard() {
  return (
    <ModuleDashboard
      title="Estimates Dashboard"
      listUrl="/admin/estimates"
      filterKey="estimates"
      queryKey="estimates"
      dateField="Estimate date"
      fetcher={estimateService.getDashboard}
    />
  );
}
