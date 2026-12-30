// Customers dashboard: /admin/customers/dashboard (the list stays at /admin/customers).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { customerService } from "@/api/services/customer.service";

export default function CustomersDashboard() {
  return (
    <ModuleDashboard
      title="Customers Dashboard"
      listUrl="/admin/customers"
      filterKey="customers"
      queryKey="customers"
      dateField="Date created"
      fetcher={customerService.getDashboard}
      rowHref={(row) => `/admin/customers/${row.id}`}
    />
  );
}
