// Tasks dashboard: /admin/tasks/dashboard (the list stays at /admin/tasks).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { taskService } from "@/api/services/task.service";

export default function TasksDashboard() {
  return (
    <ModuleDashboard
      title="Tasks Dashboard"
      listUrl="/admin/tasks"
      filterKey="tasks"
      queryKey="tasks"
      dateField="Created / finished date"
      fetcher={taskService.getDashboard}
      rowHref={(row) => `/admin/tasks?taskId=${row.id}`}
    />
  );
}
