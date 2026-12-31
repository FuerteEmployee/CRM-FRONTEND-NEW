// Goals Dashboard: /admin/goals/dashboard (the list stays at /admin/goals).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function GoalsDashboard() {
  return (
    <ModuleDashboard
      title="Goals Dashboard"
      listUrl="/admin/goals"
      filterKey="goals"
      queryKey="goals"
      dateField="End date (cards show now)"
      fetcher={moduleDashboardService.goals}
      rowHref={(row) => `/admin/goals/edit/${row.id}`}
    />
  );
}
