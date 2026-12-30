// Items Dashboard: /admin/items/dashboard (the list stays at /admin/items).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function ItemsDashboard() {
  return (
    <ModuleDashboard
      title="Items Dashboard"
      listUrl="/admin/items"
      filterKey="items"
      queryKey="items"
      dateField="Created date"
      fetcher={moduleDashboardService.items}
    />
  );
}
