// Invoices dashboard: /admin/invoices/dashboard (the list stays at /admin/invoices).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { salesService } from "@/api/services/sales.service";

export default function InvoicesDashboard() {
  return (
    <ModuleDashboard
      title="Invoices Dashboard"
      listUrl="/admin/invoices"
      filterKey="invoices"
      queryKey="invoices"
      dateField="Invoice date"
      fetcher={salesService.getInvoicesDashboard}
      rowHref={(row) => `/admin/invoices?view=${row.id}`}
    />
  );
}
