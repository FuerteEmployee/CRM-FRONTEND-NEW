// Vendors Dashboard: /admin/vendors/dashboard (the list stays at /admin/vendors).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function VendorsDashboard() {
  return (
    <ModuleDashboard
      title="Vendors Dashboard"
      listUrl="/admin/vendors"
      filterKey="vendors"
      queryKey="vendors"
      dateField="Created date"
      fetcher={moduleDashboardService.vendors}
      rowHref={(row) => `/admin/vendors/${row.id}`}
    />
  );
}
