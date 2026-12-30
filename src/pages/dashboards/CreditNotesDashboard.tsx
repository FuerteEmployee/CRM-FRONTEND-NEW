// Credit Notes dashboard: /admin/credit-notes/dashboard (the list stays at /admin/credit-notes).
import { ModuleDashboard } from "@/components/module-dashboard/ModuleDashboard";
import { creditNoteService } from "@/api/services/credit_note.service";

export default function CreditNotesDashboard() {
  return (
    <ModuleDashboard
      title="Credit Notes Dashboard"
      listUrl="/admin/credit-notes"
      filterKey="credit-notes"
      queryKey="credit-notes"
      dateField="Credit note date"
      fetcher={creditNoteService.getDashboard}
    />
  );
}
