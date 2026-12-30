// Leads dashboard: /admin/leads/dashboard (the list stays at /admin/leads).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { leadService } from "@/api/services/lead.service";

export default function LeadsDashboard() {
  return (
    <ModuleDashboard
      title="Leads Dashboard"
      listUrl="/admin/leads"
      filterKey="leads"
      queryKey="leads"
      dateField="Created date"
      fetcher={leadService.getDashboard}
      rowHref={(row) => `/admin/leads/${row.id}`}
    />
  );
}
