// Purchase Orders Dashboard: /admin/purchase-orders/dashboard (the list stays at /admin/purchase-orders).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function PurchaseOrdersDashboard() {
  return (
    <ModuleDashboard
      title="Purchase Orders Dashboard"
      listUrl="/admin/purchase-orders"
      filterKey="purchase-orders"
      queryKey="purchase-orders"
      dateField="PO date"
      fetcher={moduleDashboardService.purchaseOrders}
      rowHref={(row) => `/admin/purchase-orders?po=${row.id}`}
    />
  );
}
