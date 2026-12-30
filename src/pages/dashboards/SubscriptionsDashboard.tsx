// Subscriptions Dashboard: /admin/subscriptions/dashboard (the list stays at /admin/subscriptions).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function SubscriptionsDashboard() {
  return (
    <ModuleDashboard
      title="Subscriptions Dashboard"
      listUrl="/admin/subscriptions"
      filterKey="subscriptions"
      queryKey="subscriptions"
      dateField="Created date"
      fetcher={moduleDashboardService.subscriptions}
      rowHref={(row) => `/admin/subscriptions/edit/${row.id}`}
    />
  );
}
