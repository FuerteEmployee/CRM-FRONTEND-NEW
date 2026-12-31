// Support Dashboard: /admin/support/dashboard (the list stays at /admin/support).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function SupportDashboard() {
  return (
    <ModuleDashboard
      title="Support Dashboard"
      listUrl="/admin/support"
      filterKey="tickets"
      queryKey="support"
      dateField="Created date"
      fetcher={moduleDashboardService.support}
      rowHref={(row) => `/admin/support/view/${row.id}`}
    />
  );
}
