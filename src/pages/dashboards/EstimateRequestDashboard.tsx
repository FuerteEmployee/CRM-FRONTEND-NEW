// Estimate Request dashboard: /admin/estimate-request/dashboard (the list stays at /admin/estimate-request).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { estimateService } from "@/api/services/estimate.service";

export default function EstimateRequestDashboard() {
  return (
    <ModuleDashboard
      title="Estimate Request Dashboard"
      listUrl="/admin/estimate-request"
      filterKey="estimate-requests"
      queryKey="estimate-requests"
      dateField="Submitted date"
      fetcher={estimateService.getRequestsDashboard}
    />
  );
}
