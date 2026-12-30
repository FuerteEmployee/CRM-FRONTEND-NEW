// Projects dashboard: /admin/projects/dashboard (the list stays at /admin/projects).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { projectService } from "@/api/services/project.service";

export default function ProjectsDashboard() {
  return (
    <ModuleDashboard
      title="Projects Dashboard"
      listUrl="/admin/projects"
      filterKey="projects"
      queryKey="projects"
      dateField="Start date"
      fetcher={projectService.getDashboard}
      rowHref={(row) => `/admin/projects/view/${row.id}`}
    />
  );
}
