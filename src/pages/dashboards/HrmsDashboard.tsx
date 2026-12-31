// HRMS Dashboard: /admin/hrms/dashboard (the list stays at /admin/hrms/employees).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function HrmsDashboard() {
  return (
    <ModuleDashboard
      title="HRMS Dashboard"
      listUrl="/admin/hrms/employees"
      filterKey="hrms-dashboard"
      queryKey="hrms"
      dateField="Attendance date"
      fetcher={moduleDashboardService.hrms}
      rowHref={() => "/admin/hrms/staff/leave-management"}
    />
  );
}
