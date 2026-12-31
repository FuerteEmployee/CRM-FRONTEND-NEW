// Meetings Dashboard: /admin/meetings/dashboard (the list stays at /admin/meetings).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function MeetingsDashboard() {
  return (
    <ModuleDashboard
      title="Meetings Dashboard"
      listUrl="/admin/meetings"
      filterKey="meetings"
      queryKey="meetings"
      dateField="Meeting date"
      fetcher={moduleDashboardService.meetings}
    />
  );
}
