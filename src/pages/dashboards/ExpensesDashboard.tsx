// Expenses Dashboard: /admin/expenses/dashboard (the list stays at /admin/expenses).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { moduleDashboardService } from "@/api/services/moduleDashboard.service";

export default function ExpensesDashboard() {
  return (
    <ModuleDashboard
      title="Expenses Dashboard"
      listUrl="/admin/expenses"
      filterKey="expenses"
      queryKey="expenses"
      dateField="Expense date"
      fetcher={moduleDashboardService.expenses}
      rowHref={(row) => `/admin/expenses/edit/${row.id}`}
    />
  );
}
