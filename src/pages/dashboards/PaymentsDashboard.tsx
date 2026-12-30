// Payments dashboard: /admin/payments/dashboard (the list stays at /admin/payments).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { salesService } from "@/api/services/sales.service";

export default function PaymentsDashboard() {
  return (
    <ModuleDashboard
      title="Payments Dashboard"
      listUrl="/admin/payments"
      filterKey="payments"
      queryKey="payments"
      dateField="Payment date"
      fetcher={salesService.getPaymentsDashboard}
      // A payment opens its invoice (a payment without one has no page).
      rowHref={(row) => (row.invoiceId ? `/admin/invoices?view=${row.invoiceId}` : undefined)}
    />
  );
}
