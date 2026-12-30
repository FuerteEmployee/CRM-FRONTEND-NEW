// Quotations dashboard: /admin/quotations/dashboard. The Quotations page opens
// on its own small "Dashboard" tab, so List goes straight to its list tab.
// That list has no Filter button, so the cards here are not clickable.
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { quotationService } from "@/api/services/quotation.service";

export default function QuotationsDashboard() {
  return (
    <ModuleDashboard
      title="Quotations Dashboard"
      listUrl="/admin/quotations?tab=list"
      filterKey="quotations"
      queryKey="quotations"
      dateField="Quotation date"
      fetcher={(params) => quotationService.getDashboard(params)}
      rowHref={() => "/admin/quotations?tab=approvals"}
    />
  );
}
