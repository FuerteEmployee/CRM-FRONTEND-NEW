// Purchases Dashboard: /admin/purchases/dashboard (the list stays at /admin/purchases).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function PurchasesDashboard() {
  return (
    <ModuleDashboard
      title="Purchases Dashboard"
      listUrl="/admin/purchases"
      filterKey="purchases"
      queryKey="purchases"
      dateField="Bill date"
      fetcher={moduleDashboardService.purchases}
    />
  );
}
