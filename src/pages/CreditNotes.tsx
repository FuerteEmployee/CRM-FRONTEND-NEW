import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "@/context/SettingsContext";
import { getCompanyInfo, companyInfoHtml } from "@/lib/companyInfo";
import { escapeHtml } from "@/lib/richText";
import { settingOn } from "@/lib/invoiceDisplay";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  Search,
  Download,
  FileText,
  Printer,
  Receipt,
  Eye,
  Trash2,
  Mail,
  ChevronDown,
  X,
  Pencil,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Link as LinkIcon,
  Image as ImageIcon,
} from "lucide-react";
import { RichTextEditor } from "@/components/shared/RichTextEditor";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { creditNoteService } from "@/api/services/credit_note.service";
import { reminderService } from "@/api/services/reminder.service";
import { staffService } from "@/api/services/staff.service";
import { LeadReminderModal, type LeadReminderFormData } from "@/components/leads/LeadReminderModal";
import { useReminderSettings } from "@/lib/reminderSettings";
import { formatDate, formatDateTime } from "@/lib/dateFormat";
import { TableActions } from "@/components/TableActions";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { TableContainer, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty, TablePagination, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/components/ui/table";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import { ExportButton } from "@/components/ui/export-button";
import { ImportDialog, type ImportColumn } from "@/components/ui/import-dialog";
import { useCurrency } from "@/context/CurrencyContext";
import { financeService } from "@/api/services/finance.service";
import { defaultPageSize } from "@/lib/tablePageSize";
import { useTableSort, sortRows } from "@/lib/tableSort";
import { Linkify } from "@/components/chat/LinkifiedText";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, ruleFilterParams, type FilterField } from "@/components/ui/rule-filter";
import { ALL_DATES, dateFilterParams, inDateFilter, type DateFilterValue } from "@/lib/dateRange";
import { customerService } from "@/api/services/customer.service";

const statusMap: Record<number, { label: string; color: string }> = {
  1: { label: "Open", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  2: { label: "Closed", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  3: { label: "Void", color: "bg-slate-50 text-slate-700 border-slate-200" },
};

// Table header arrow sort: column header → sort key the backend whitelists
// (credit_note_controller CREDIT_NOTE_SORT_COLUMNS). Status sorts by its code
// (Open → Closed → Void).
const CREDIT_NOTE_SORT_BY_HEADER: Record<string, string> = {
  "Credit Note #": "number", "Customer": "customer", "Date": "date", "Status": "status",
  "Reference#": "reference", "Amount": "total", "Remaining Amount": "remaining",
};
const CREDIT_NOTE_SORT_KEYS = new Set(Object.values(CREDIT_NOTE_SORT_BY_HEADER));

// What each column is sorted by when every credit note is already loaded
// ("All" mode, export) — the same values the backend sorts by.
const creditNoteSortValue = (cn: any, key: string): unknown => {
  const num = (v: any) => (v === null || v === undefined || String(v).trim() === "" || Number.isNaN(Number(v)) ? null : Number(v));
  switch (key) {
    case "number": return cn.number;
    case "customer": return cn.client?.company;
    case "date": return cn.date;
    case "status": return num(cn.status ?? 1);
    case "reference": return cn.reference;
    case "total": return num(cn.total);
    case "remaining": return num(cn.remaining_amount ?? cn.total ?? 0);
    default: return null;
  }
};

// Import popup columns = sample-file headers the backend's importCreditNotes reads.
const CREDIT_NOTE_IMPORT_COLUMNS: ImportColumn[] = [
  { key: "Customer", sample: "Existing Customer Name", required: true, aliases: ["Company", "Company Name", "Client", "Party Name"] },
  { key: "Credit Note #", sample: "CN-0001", aliases: ["Number", "Credit Note No", "Credit Note Number", "CN No"] },
  { key: "Amount", sample: 5000, aliases: ["Total", "Value"] },
  { key: "Date", sample: "2026-12-01", aliases: ["Credit Note Date"] },
  { key: "Status", sample: "Open" },
  { key: "Reference", sample: "INV-1001 return", core: false, aliases: ["Ref", "Remarks"] },
];

const CreditNotes = () => {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);
  const [itemsPerPage, setItemsPerPage] = useState(() => String(defaultPageSize(10)));
  const [currentPage, setCurrentPage] = useState(1);
  const [viewItem, setViewItem] = useState<any>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const { symbol, formatAmount } = useCurrency();

  // Table header arrows (?sort=&dir=): the backend sorts paged lists, "All"
  // mode and export sort here.
  const tableSort = useTableSort((k) => CREDIT_NOTE_SORT_KEYS.has(k));
  useEffect(() => {
    setCurrentPage(1);
  }, [tableSort.key, tableSort.dir]);
  // "Filter" button: saved rules + the date filter, both run on the server (paged and "All" mode).
  const [dateFilter, setDateFilterRaw] = useState<DateFilterValue>(ALL_DATES); // by credit note date
  const setDateFilter = (v: DateFilterValue) => { setDateFilterRaw(v); setCurrentPage(1); };
  const [ruleFilter, setRuleFilterRaw] = useRuleFilter("credit-notes");
  const setRuleFilter = (v: any) => { setRuleFilterRaw(v); setCurrentPage(1); };
  const { data: filterStaff = [] } = useQuery<any[]>({ queryKey: ["staff"], queryFn: staffService.getAll, staleTime: 5 * 60 * 1000 });
  const { data: filterCustomers = [] } = useQuery<any[]>({
    queryKey: ["customers-filter-options"],
    queryFn: async () => { const r: any = await customerService.getAll(); return Array.isArray(r) ? r : r?.data || []; },
    staleTime: 5 * 60 * 1000,
  });
  const creditNoteFilterFields: FilterField[] = useMemo(() => {
    const staffOpts = (Array.isArray(filterStaff) ? filterStaff : []).map((s: any) => ({ value: String(s._id), label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.email }));
    const customerOpts = (Array.isArray(filterCustomers) ? filterCustomers : []).map((c: any) => ({ value: String(c._id), label: c.company || c.firstname || "Unnamed" }));
    return [
      { key: "number", label: "Credit Note #", type: "text" },
      { key: "client", label: "Customer", type: "select", options: customerOpts },
      { key: "status", label: "Status", type: "select", options: [{ value: "1", label: "Open" }, { value: "2", label: "Closed" }, { value: "3", label: "Void" }] },
      { key: "date", label: "Credit Note Date", type: "date" },
      { key: "createdAt", label: "Created Date", type: "date" },
      { key: "total", label: "Total", type: "number" },
      { key: "subtotal", label: "Subtotal", type: "number" },
      { key: "reference", label: "Reference #", type: "text" },
      { key: "project", label: "Project", type: "text" },
      { key: "currency", label: "Currency", type: "text" },
      { key: "branch", label: "Branch", type: "text" },
      { key: "gstin", label: "GSTIN", type: "text" },
      { key: "admin_note", label: "Admin Note", type: "text" },
      { key: "client_note", label: "Client Note", type: "text" },
      { key: "item", label: "Item", type: "text" },
      { key: "invoice_number", label: "Applied to Invoice #", type: "text" },
      { key: "created_by", label: "Created By", type: "select", options: staffOpts },
      { key: "open_with_credit", label: "Open with credit left", type: "preset" },
      { key: "fully_used", label: "Fully used", type: "preset" },
      { key: "created_by_me", label: "Created by me", type: "preset" },
      { key: "dated_today", label: "Dated today", type: "preset" },
    ];
  }, [filterStaff, filterCustomers]);
  const sortCreditNoteRows = (rows: any[]) =>
    tableSort.key ? sortRows(rows, (cn) => creditNoteSortValue(cn, tableSort.key as string), tableSort.dir) : rows;

  // Paginated server-side once a finite page size is chosen; "All" keeps
  // the legacy full fetch, filtered client-side exactly as this page always has.
  interface CreditByCurrency { currency: string; amount: number }
  interface CreditNotesPage { rows: any[]; total: number; pages: number; creditsAvailable: number; creditsByCurrency?: CreditByCurrency[] }
  const { data: creditNotesResult, isLoading, isError, error } = useQuery<CreditNotesPage>({
    // "All" mode sorts in the browser (below), so a sort change doesn't refetch it.
    queryKey: ["creditNotes", itemsPerPage, currentPage, debouncedSearch, dateFilter, ruleFilter, itemsPerPage === "All" ? null : tableSort.key, itemsPerPage === "All" ? null : tableSort.dir],
    queryFn: async () => {
      const matchesSearch = (cn: any, q: string) =>
        !q ||
        (cn.number || "").toLowerCase().includes(q) ||
        (cn.client?.company || "").toLowerCase().includes(q) ||
        (cn._id || "").toLowerCase().includes(q) ||
        (cn.reference || "").toLowerCase().includes(q) ||
        (statusMap[cn.status]?.label || "").toLowerCase().includes(q);

      if (itemsPerPage === "All") {
        const response = await creditNoteService.getAll(ruleFilterParams(ruleFilter).filters ? ruleFilterParams(ruleFilter) : undefined);
        const rows: any[] = Array.isArray(response) ? response : response?.data || [];
        // Credit left = total minus what was applied to invoices, kept per currency.
        const byCur = new Map<string, number>();
        rows.filter((cn: any) => cn.status === 1).forEach((cn: any) => {
          const applied = (cn.invoices_credited || []).reduce((a: number, x: { amount?: number }) => a + (Number(x?.amount) || 0), 0);
          const left = Math.max((Number(cn.total) || 0) - applied, 0);
          if (left > 0.005) byCur.set(cn.currency || "", (byCur.get(cn.currency || "") || 0) + left);
        });
        const creditsByCurrency = [...byCur].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => b.amount - a.amount);
        const creditsAvailable = creditsByCurrency.reduce((a, r) => a + r.amount, 0);
        const q = debouncedSearch.toLowerCase();
        const rowsFiltered = rows.filter((cn: any) => matchesSearch(cn, q) && inDateFilter(cn.date, dateFilter));
        return { rows: rowsFiltered, total: rowsFiltered.length, pages: 1, creditsAvailable, creditsByCurrency };
      }

      const res: any = await creditNoteService.getAll({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch || undefined,
        ...dateFilterParams(dateFilter),
        ...ruleFilterParams(ruleFilter),
        sort: tableSort.key || undefined,
        dir: tableSort.key ? tableSort.dir : undefined,
      });
      if (Array.isArray(res)) return { rows: [], total: 0, pages: 1, creditsAvailable: 0 };
      return {
        rows: res?.data ?? [],
        total: res?.total ?? 0,
        pages: res?.pages ?? 1,
        creditsAvailable: res?.creditsAvailable ?? 0,
        creditsByCurrency: res?.creditsAvailableByCurrency ?? [],
      };
    },
    placeholderData: keepPreviousData,
    retry: false,
  });
  const creditNotes: any[] = useMemo(() => {
    const rows = creditNotesResult?.rows ?? [];
    return itemsPerPage === "All" ? sortCreditNoteRows(rows) : rows;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creditNotesResult, itemsPerPage, tableSort.key, tableSort.dir]);

  const { data: currencies = [] } = useQuery<any[]>({
    queryKey: ["currencies"],
    queryFn: financeService.getCurrencies,
    staleTime: 5 * 60 * 1000,
  });

  const formatRowAmount = (row: any, value: number, fractionDigits = 2): string => {
    const cur = currencies.find((c: any) => c.name === row?.currency) || currencies.find((c: any) => c.isdefault) || null;
    const sym = cur?.symbol ?? symbol;
    const placement = cur?.placement ?? "before";
    const decimalSeparator = cur?.decimal_separator ?? ".";
    const thousandSeparator = cur?.thousand_separator ?? ",";
    const parts = Math.abs(value || 0).toFixed(fractionDigits).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator);
    const formatted = parts.join(decimalSeparator);
    const signed = (value || 0) < 0 ? `-${formatted}` : formatted;
    return placement === "before" ? `${sym}${signed}` : `${signed}${sym}`;
  };

  const importMutation = useMutation({
    mutationFn: (rows: any[]) => creditNoteService.import(rows),
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["creditNotes"] });
      const count = data?.data?.count ?? data?.count ?? 0;
      const skipped = data?.data?.skipped ?? data?.skipped ?? 0;
      toast({ title: count === 0 ? "No New Credit Notes" : "Import Successful", description: count === 0 ? "All credit notes already exist." : `Imported ${count} credit note(s)${skipped ? `, skipped ${skipped} duplicate(s)` : ""}.`, variant: count === 0 ? "destructive" : "default" });
    },
    onError: (err: any) => toast({ title: tr("Import Failed"), description: err?.response?.data?.message || err.message, variant: "destructive" }),
  });

  const handleImportData = (rows: Record<string, any>[]) => {
    const valid = rows.filter(r => r["company"] || r["Company"] || r["number"] || r["Credit Note #"] || r["total"] || r["Total"] || r["Amount"] || r["Customer"]);
    if (!valid.length) { toast({ title: tr("No valid rows"), description: tr("Each row needs at least a company or credit note number."), variant: "destructive" }); return; }
    importMutation.mutate(valid as any);
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => creditNoteService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["creditNotes"] });
      toast({
        title: tr("Deleted"),
        description: tr("Credit Note deleted successfully."),
        className: "bg-emerald-600 text-white border-none",
      });
    },
    onError: (error: any) => {
      toast({
        title: tr("Error"),
        description: error.message || "Failed to delete credit note.",
        variant: "destructive",
      });
    },
  });

  const totalCreditNotes = creditNotesResult?.total ?? 0;
  const cnPageSize = itemsPerPage === "All" ? (totalCreditNotes || 1) : parseInt(itemsPerPage);
  const totalCnPages = creditNotesResult?.pages ?? 1;
  const safeCnPage = Math.min(currentPage, totalCnPages);
  const paginatedCreditNotes = creditNotes;

  // Always the whole tenant's total, independent of the active search —
  // computed server-side since only the current page is kept in memory.
  const totalCreditsAvailable = creditNotesResult?.creditsAvailable ?? 0;
  // Several currencies are shown side by side, never added together.
  const creditsByCurrency = creditNotesResult?.creditsByCurrency ?? [];
  const creditsText = creditsByCurrency.length > 1
    ? creditsByCurrency.map((r) => `${r.currency || ""} ${r.amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`.trim()).join(" · ")
    : formatAmount(totalCreditsAvailable);

  // Export needs the full filtered set, not just the current page — fetched
  // on demand only when the user actually exports.
  const loadAllFilteredCreditNotes = async () => {
    const response = await creditNoteService.getAll(ruleFilterParams(ruleFilter).filters ? ruleFilterParams(ruleFilter) : undefined);
    const rows: any[] = Array.isArray(response) ? response : response?.data || [];
    const q = debouncedSearch.toLowerCase();
    return sortCreditNoteRows(rows.filter((cn: any) => inDateFilter(cn.date, dateFilter) && (
      !q ||
      (cn.number || "").toLowerCase().includes(q) ||
      (cn.client?.company || "").toLowerCase().includes(q) ||
      (cn._id || "").toLowerCase().includes(q) ||
      (cn.reference || "").toLowerCase().includes(q) ||
      (statusMap[cn.status]?.label || "").toLowerCase().includes(q)
    )));
  };

  return (
    <DashboardLayout>
      <div className="p-6 space-y-8 animate-in fade-in duration-500">
        {/* Header Actions */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary/10 rounded-2xl">
              <Receipt className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight">{tr("Credit Notes")}</h2>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                {tr("Manage customer credit balances & void adjustments")}
              </p>
            </div>
          </div>
          {can("Credit Notes", "Create") && (
            <Button
              className="rounded-xl font-black gap-2 shadow-lg shadow-primary/20 px-6 h-11 uppercase text-xs tracking-widest"
              onClick={() => navigate("/admin/credit-notes/create")}
            >
              <Plus className="h-4 w-4" />
              {tr("New Credit Note")}
            </Button>
          )}
        </div>

        {/* Credits Available Banner */}
        <div className="bg-primary/5 border border-primary/10 rounded-[2rem] p-6 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white rounded-xl shadow-sm border border-primary/10">
              <Receipt className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-xl font-black text-foreground">
                {creditsText} {tr("credits available.")}
              </p>
              <p className="text-[10px] font-bold text-primary uppercase tracking-widest mt-1">
                {tr("Available balance to apply to invoices")}
              </p>
            </div>
          </div>
        </div>

        {/* Table Controls */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-muted/10 p-4 rounded-2xl border border-border/50">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={itemsPerPage} onValueChange={(v) => { setItemsPerPage(v); setCurrentPage(1); }}>
              <SelectTrigger className="h-9 w-[80px] bg-background border-none shadow-sm rounded-lg text-xs font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["10", "25", "50", "100", "All"].map((v) => (
                  <SelectItem key={v} value={v}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              className="h-11 px-6 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest border-border/50 shadow-sm hover:bg-muted/50"
              onClick={() => toast({ title: tr("Bulk Actions"), description: tr("Select items first to apply bulk actions.") })}
            >
              {tr("Bulk Actions")}
            </Button>
            <ExportButton
              data={loadAllFilteredCreditNotes}
              filename="credit_notes"
              columns={[
                { header: "Credit Note #", key: (cn) => cn.number || `CN-${cn._id?.substring(0, 6)}` },
                { header: "Customer", key: (cn) => cn.client?.company || "N/A" },
                { header: "Date", key: "date" },
                { header: "Status", key: (cn) => statusMap[cn.status]?.label || "Open" },
                { header: "Reference", key: (cn) => cn.reference || "-" },
                { header: "Amount", key: "total" },
                { header: "Remaining Amount", key: (cn) => cn.remaining_amount ?? cn.total ?? 0 }
              ]}
            />
            <ImportDialog
              title="Import Credit Notes"
              triggerLabel="Import"
              columns={CREDIT_NOTE_IMPORT_COLUMNS}
              onData={handleImportData}
              loading={importMutation.isPending}
              templateFilename="credit_notes_sample_import.xlsx"
              sheetName="Credit Notes"
              mappingNote="'Customer' must match an existing customer's company name. Status: Open / Closed / Void. A Credit Note # that already exists is skipped."
            />
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder={tr("Search credit notes...")}
                className="pl-9 h-9 bg-background border-none shadow-sm rounded-lg text-xs"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              />
            </div>
            <RuleFilter moduleKey="credit-notes" fields={creditNoteFilterFields} value={ruleFilter} onChange={setRuleFilter} dateFilter={{ value: dateFilter, onChange: setDateFilter, field: "Credit note date" }} />
          </div>
        </div>

        {/* Error State */}
        {isError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 p-4 text-sm font-bold">
            {tr("Couldn't load credit notes:")} {(error as any)?.message || "You may not have permission to view this data."}
          </div>
        )}

        {/* Credit Notes Table */}
        <TableContainer>
          <Table>
            <TableHeader>
              <TableRow>
                {["Credit Note #", "Customer", "Date", "Status", "Reference#", "Amount", "Remaining Amount", "Actions"].map((h) => (
                  <TableHead key={h} className={h === "Actions" ? STICKY_ACTION_HEAD : undefined} {...(CREDIT_NOTE_SORT_BY_HEADER[h] ? tableSort.headProps(CREDIT_NOTE_SORT_BY_HEADER[h]) : {})}>
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <SkeletonTableRows rows={6} colSpan={8} />
              ) : paginatedCreditNotes.length === 0 ? (
                <TableEmpty colSpan={8}>{tr("No credit notes found.")}</TableEmpty>
              ) : (
                paginatedCreditNotes
                  .map((note: any) => {
                    const status = statusMap[note.status] || statusMap[1];
                    return (
                      <TableRow key={note._id}>
                        <TableCell
                          className="font-bold text-primary cursor-pointer hover:underline"
                          onClick={() => setViewItem(note)}
                        >
                          {note.number || `CN-${note._id?.substring(0, 6)}`}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {note.client?.company || "N/A"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {note.date ? formatDate(note.date) : "-"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn("text-[10px] font-black uppercase tracking-widest px-3 py-1", status.color)}>
                            {status.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-foreground">
                          {note.reference || "-"}
                        </TableCell>
                        <TableCell className="font-black text-foreground">
                          {formatRowAmount(note, note.total || 0)}
                        </TableCell>
                        <TableCell className="font-black text-primary">
                          {formatRowAmount(note, note.remaining_amount ?? note.total ?? 0)}
                        </TableCell>
                        <TableCell className={STICKY_ACTION_CELL}>
                          <TableActions
                            onView={() => setViewItem(note)}
                            onEdit={can("Credit Notes", "Edit") ? () => navigate(`/admin/credit-notes/edit/${note._id}`) : undefined}
                            onDelete={can("Credit Notes", "Delete") ? () => deleteMutation.mutate(note._id) : undefined}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })
              )}
            </TableBody>
          </Table>
          <TablePagination page={safeCnPage} pageSize={cnPageSize} total={totalCreditNotes} onPageChange={setCurrentPage} />
        </TableContainer>
      </div>

      {/* View Dialog */}
      <Dialog open={!!viewItem} onOpenChange={() => setViewItem(null)}>
        <DialogContent 
          className="max-w-5xl h-[85vh] p-0 border-none shadow-2xl bg-white overflow-hidden flex flex-col rounded-xl"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">{tr("Credit Note View")}</DialogTitle>
          <CreditNoteViewContent 
            viewItem={viewItem} 
            onClose={() => setViewItem(null)} 
          />
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

// Extracted Component for the View Content so we can use queries easily
const CreditNoteViewContent = ({ viewItem, onClose }: { viewItem: any, onClose: () => void }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("Credit Note");
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [isApplyInvoiceModalOpen, setIsApplyInvoiceModalOpen] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailForm, setEmailForm] = useState({ to: "", cc: "", subject: "", body: "", attachPdf: true });
  const emptyReminderForm: LeadReminderFormData = { date: "", staff: "", description: "", notify_by_email: false };
  const [reminderForm, setReminderForm] = useState<LeadReminderFormData>(emptyReminderForm);
  const { defaultStaff } = useReminderSettings();
  const [reminderSearch, setReminderSearch] = useState("");
  const [reminderItemsPerPage, setReminderItemsPerPage] = useState("10");
  const [reminderPage, setReminderPage] = useState(1);
  const { toast } = useToast();
  const { symbol } = useCurrency();
  const queryClient = useQueryClient();
  const [applyAmounts, setApplyAmounts] = useState<Record<string, string>>({});
  const [isApplying, setIsApplying] = useState(false);
  const { getSetting } = useSettings();
  // Company name + details from Setup > Settings > Company Information (no other company's name as fallback).
  const companyName = getSetting("companyName", "");
  const companyInfoBlock = companyInfoHtml(getCompanyInfo((k) => getSetting(k, "")));

  const handleApplyCredits = async () => {
    setIsApplying(true);
    try {
      const allocations = Object.entries(applyAmounts)
        .map(([invoiceId, amtStr]) => ({ invoiceId, amount: Number(amtStr) }))
        .filter((alloc) => alloc.amount > 0);

      if (allocations.length === 0) {
        toast({ title: tr("No credits applied"), description: tr("Please enter an amount to apply to at least one invoice."), variant: "destructive" });
        setIsApplying(false);
        return;
      }

      const totalToApply = allocations.reduce((sum, a) => sum + a.amount, 0);
      const remainingCredits = item.remaining_amount ?? item.total;
      if (totalToApply > remainingCredits) {
        toast({ title: tr("Insufficient Credits"), description: `You are attempting to apply ${formatAmount(totalToApply)} but only have ${formatAmount(remainingCredits)} available.`, variant: "destructive" });
        setIsApplying(false);
        return;
      }

      for (const alloc of allocations) {
        await creditNoteService.applyToInvoice(item._id, {
          invoiceId: alloc.invoiceId,
          amount: alloc.amount
        });
      }

      toast({
        title: tr("Credits Applied"),
        description: tr("Your credits have been successfully applied to the selected invoice(s)."),
        className: "bg-emerald-600 text-white border-none",
      });

      setApplyAmounts({});
      setIsApplyInvoiceModalOpen(false);

      queryClient.invalidateQueries({ queryKey: ["creditNotes"] });
      queryClient.invalidateQueries({ queryKey: ["creditNoteFull", item._id] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    } catch (error: any) {
      console.error("Apply credits error:", error);
      toast({
        title: tr("Error Applying Credits"),
        description: error?.response?.data?.message || "Failed to apply credits to invoice.",
        variant: "destructive",
      });
    } finally {
      setIsApplying(false);
    }
  };

  const { data: fullData, isLoading } = useQuery({
    queryKey: ["creditNoteFull", viewItem?._id],
    queryFn: () => creditNoteService.getById(viewItem?._id),
    enabled: !!viewItem?._id,
  });

  const { data: currencies = [] } = useQuery<any[]>({
    queryKey: ["currencies"],
    queryFn: financeService.getCurrencies,
    staleTime: 5 * 60 * 1000,
  });

  // Reminders tab: real reminders (rel_type "credit_note"), delivered by the
  // server like Lead / Customer ones (Setup > Settings > Reminders).
  const { data: creditNoteReminders = [] } = useQuery<any[]>({
    queryKey: ["credit-note-reminders", viewItem?._id],
    queryFn: () => reminderService.getReminders(viewItem?._id, "credit_note"),
    enabled: !!viewItem?._id && activeTab === "Reminders",
  });
  const { data: assignableStaff = [] } = useQuery<any[]>({
    queryKey: ["staff", "assignable"],
    queryFn: staffService.getAssignable,
    enabled: isReminderModalOpen,
  });
  const reminderStaffOptions = assignableStaff.map((s: any) => ({
    label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.email,
    value: s._id,
  }));
  const createCnReminder = useMutation({
    mutationFn: () =>
      reminderService.createReminder({
        rel_id: viewItem?._id,
        rel_type: "credit_note",
        date: new Date(reminderForm.date).toISOString(),
        staff: reminderForm.staff,
        description: reminderForm.description,
        notify_by_email: reminderForm.notify_by_email,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["credit-note-reminders", viewItem?._id] });
      toast({ title: tr("Reminder Set"), description: tr("Your reminder has been saved successfully."), className: "bg-emerald-600 text-white border-none" });
      setIsReminderModalOpen(false);
      setReminderForm(emptyReminderForm);
    },
    onError: (err: any) => toast({ title: tr("Error"), description: err?.message || "Failed to set reminder", variant: "destructive" }),
  });
  const shownReminders = (() => {
    const q = reminderSearch.trim().toLowerCase();
    const list = q
      ? creditNoteReminders.filter((r: any) =>
          `${r.description || ""} ${r.staff?.firstname || ""} ${r.staff?.lastname || ""}`.toLowerCase().includes(q))
      : creditNoteReminders;
    return list;
  })();
  // One page of the reminders (10 / 25 / 50 / 100 per page, or All), with page buttons below.
  const reminderSize = reminderItemsPerPage === "All" ? Math.max(shownReminders.length, 1) : Number(reminderItemsPerPage) || 10;
  const reminderPages = Math.max(1, Math.ceil(shownReminders.length / reminderSize));
  const safeReminderPage = Math.min(reminderPage, reminderPages);
  const pagedReminders = shownReminders.slice((safeReminderPage - 1) * reminderSize, safeReminderPage * reminderSize);

  const item = fullData || viewItem;

  if (!item) return null;

  // Setup > Settings > Credit Notes > "Show Project Name On Credit Note".
  const cnProjectName = settingOn(getSetting("cnShowProject", false)) ? String(item.project_name || "") : "";

  const status = statusMap[item.status] || statusMap[1];

  // This view only ever renders ONE credit note (`item`), so its currency is fixed for the whole component.
  const activeCurrency = currencies.find((c: any) => c.name === item?.currency) || currencies.find((c: any) => c.isdefault) || null;
  const activeSymbol = activeCurrency?.symbol ?? symbol;
  const formatAmount = (value: number, fractionDigits = 2): string => {
    const placement = activeCurrency?.placement ?? "before";
    const decimalSeparator = activeCurrency?.decimal_separator ?? ".";
    const thousandSeparator = activeCurrency?.thousand_separator ?? ",";
    const parts = Math.abs(value || 0).toFixed(fractionDigits).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator);
    const formatted = parts.join(decimalSeparator);
    const signed = (value || 0) < 0 ? `-${formatted}` : formatted;
    return placement === "before" ? `${activeSymbol}${signed}` : `${signed}${activeSymbol}`;
  };

  const generatePdfHtml = () => {
    return `
      <html>
        <head>
          <title>Credit Note ${item.number || `CN-${item._id?.substring(0, 6)}`}</title>
          <style>
            body { font-family: system-ui, sans-serif; padding: 40px; color: #1e293b; max-width: 800px; margin: 0 auto; }
            .header { display: flex; justify-content: space-between; margin-bottom: 40px; }
            .title { font-size: 32px; font-weight: 800; color: #2563eb; margin-bottom: 10px; }
            .company { font-weight: bold; font-size: 18px; color: #0f172a; }
            .meta { font-size: 14px; color: #475569; line-height: 1.6; }
            table { width: 100%; border-collapse: collapse; margin-top: 30px; }
            th { background: #fee2e2; color: #dc2626; padding: 12px; text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; }
            td { padding: 12px; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
            .totals { margin-top: 30px; width: 50%; float: right; }
            .totals-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
            .totals-row.grand { font-weight: 800; font-size: 18px; color: #0f172a; border-bottom: none; }
            @media print {
              body { padding: 0; }
              @page { margin: 2cm; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="title">${item.number || `CN-${item._id?.substring(0, 6)}`}</div>
              <div class="company">${companyName}</div>${companyInfoBlock}
            </div>
            <div style="text-align: right">
              <div style="margin-bottom: 15px;">
                <div style="font-size: 12px; color: #64748b; font-weight: bold; margin-bottom: 5px;">BILL TO</div>
                <div class="company" style="color: #2563eb;">${item.client?.company || 'Customer'}</div>
              </div>
              <div class="meta">
                <b>Credit Note Date:</b> ${item.date ? formatDate(item.date) : '-'}<br/>
                <b>Reference:</b> ${item.reference || '-'}${cnProjectName ? `<br/><b>Project:</b> ${escapeHtml(cnProjectName)}` : ''}
              </div>
            </div>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              ${(item.items || []).map((i: any) => `
                <tr>
                  <td><b>${i.description}</b></td>
                  <td>${i.qty}</td>
                  <td>${formatAmount(i.rate || 0)}</td>
                  <td>${formatAmount((i.qty || 0) * (i.rate || 0))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="totals">
            <div class="totals-row">
              <span>Subtotal</span>
              <span>${formatAmount(item.subtotal || 0)}</span>
            </div>
            <div class="totals-row grand">
              <span>Total</span>
              <span>${formatAmount(item.total || 0)}</span>
            </div>
          </div>
        </body>
      </html>
    `;
  };

  const handlePdfAction = (action: 'view' | 'new_tab' | 'download' | 'print') => {
    const html = generatePdfHtml();
    const blob = new Blob([action === 'print' ? html.replace('<body>', '<body onload="window.print()">') : html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);

    if (action === 'download') {
      const a = document.createElement('a');
      a.href = url;
      a.download = `Credit_Note_${item.number || item._id}.html`;
      a.click();
      toast({ title: tr("Download Started"), description: tr("Your document is downloading.") });
    } else {
      window.open(url, action === 'view' ? 'PDF_Viewer' : '_blank', action === 'view' ? 'width=800,height=900' : '');
    }
  };

  const tabs = ["Credit Note", "Invoices Credited", "Refunds", "Reminders"];

  return (
    <div className="flex flex-col h-full w-full bg-slate-50/50">
      {/* Top Tabs */}
      <div className="flex items-center justify-between px-6 pt-4 bg-slate-50 border-b border-slate-200">
        <div className="flex items-center gap-8">
          {tabs.map((tab) => (
            <button 
              key={tab} 
              onClick={() => setActiveTab(tab)}
              className={cn(
                "pb-3 text-[13px] font-bold transition-colors border-b-2",
                activeTab === tab 
                  ? "border-slate-900 text-slate-900" 
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Scrollable Area */}
      <div className="flex-1 overflow-y-auto bg-white">
        {isLoading ? (
          <div className="p-8 space-y-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <div className="p-8">
            {activeTab === "Credit Note" && (
              <div className="animate-in fade-in duration-300">
                {/* Toolbar */}
                <div className="flex items-center justify-between mb-10">
                  <Badge variant="outline" className="border-blue-200 text-blue-600 bg-blue-50 px-3 py-1 font-bold text-xs uppercase tracking-widest">
                    {status.label}
                  </Badge>
                  
                  <div className="flex items-center gap-2">
                    <Button className="bg-slate-800 hover:bg-slate-900 text-white font-bold h-9 px-4 rounded-lg text-xs shadow-md" onClick={() => setIsApplyInvoiceModalOpen(true)}>
                      {tr("Apply to invoice")}
                    </Button>
                    <Button variant="outline" size="icon" className="h-9 w-9 rounded-lg border-slate-200 hover:bg-slate-50" onClick={() => {
                      onClose();
                      navigate(`/admin/credit-notes/edit/${item._id}`);
                    }}>
                      <Pencil className="h-4 w-4 text-slate-600" />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="h-9 gap-2 rounded-lg border-slate-200 hover:bg-slate-50 px-3">
                          <FileText className="h-4 w-4 text-slate-600" />
                          <span className="text-xs font-bold text-slate-700">{tr("PDF")}</span>
                          <ChevronDown className="h-3 w-3 text-slate-400 ml-1" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48 rounded-xl border border-slate-200 shadow-xl">
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2" onClick={() => handlePdfAction('view')}>{tr("View PDF")}</DropdownMenuItem>
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2" onClick={() => handlePdfAction('new_tab')}>{tr("View PDF in new TAB")}</DropdownMenuItem>
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2" onClick={() => handlePdfAction('download')}>{tr("Download")}</DropdownMenuItem>
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2" onClick={() => handlePdfAction('print')}>{tr("Print")}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    <Button variant="outline" size="icon" className="h-9 w-9 rounded-lg border-slate-200 hover:bg-slate-50" onClick={() => setIsEmailModalOpen(true)}>
                      <Mail className="h-4 w-4 text-slate-600" />
                    </Button>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="h-9 gap-2 rounded-lg border-slate-200 hover:bg-slate-50 px-3">
                          <span className="text-xs font-bold text-slate-700">{tr("More")}</span>
                          <ChevronDown className="h-3 w-3 text-slate-400 ml-1" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-40 rounded-xl border border-slate-200 shadow-xl">
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2">{tr("Refund")}</DropdownMenuItem>
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2">{tr("Void")}</DropdownMenuItem>
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2">{tr("Attach File")}</DropdownMenuItem>
                        <DropdownMenuItem className="text-xs font-bold cursor-pointer py-2 text-red-600 focus:text-red-600">{tr("Delete")}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Document Header */}
                <div className="flex justify-between items-start mb-12">
                  <div className="space-y-4">
                    <h2 className="text-3xl font-bold text-blue-600 tracking-tight">
                      {item.number || `CN-${item._id?.substring(0, 6)}`}
                    </h2>
                    <div className="text-[13px] text-slate-600 space-y-1">
                      <p className="font-bold text-slate-900 text-base">{companyName}</p>
                    </div>
                  </div>

                  <div className="text-right space-y-1">
                    <p className="text-[13px] text-slate-500 font-semibold mb-1">{tr("Bill To")}</p>
                    <button 
                      className="text-blue-600 font-bold text-[15px] hover:underline uppercase block mb-6 ml-auto"
                      onClick={() => {
                        onClose();
                        navigate(`/admin/customers/${typeof item.client === 'object' ? item.client?._id : item.client}`);
                      }}
                    >
                      {item.client?.company || "Customer"}
                    </button>

                    <p className="text-[13px] font-semibold text-slate-800">
                      {tr("Credit Note Date:")} <span className="font-normal text-slate-600">{item.date ? formatDate(item.date) : "-"}</span>
                    </p>
                    <p className="text-[13px] font-semibold text-slate-800">
                      {tr("Reference:")} <span className="font-normal text-slate-600">{item.reference || "-"}</span>
                    </p>
                    {cnProjectName && (
                      <p className="text-[13px] font-semibold text-slate-800">
                        {tr("Project:")} <span className="font-normal text-slate-600">{cnProjectName}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Red Header Table */}
                <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm">
                  <table className="w-full text-sm">
                    <thead className="bg-[#ff0000] text-white">
                      <tr>
                        <th className="py-3.5 px-4 text-left font-bold w-12">#</th>
                        <th className="py-3.5 px-4 text-left font-bold">{tr("Item")}</th>
                        <th className="py-3.5 px-4 text-left font-bold w-24">{tr("Qty")}</th>
                        <th className="py-3.5 px-4 text-left font-bold w-32">{tr("Rate")}</th>
                        <th className="py-3.5 px-4 text-left font-bold w-32">{tr("Tax")}</th>
                        <th className="py-3.5 px-4 text-right font-bold w-32">{tr("Amount")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {item.items && item.items.length > 0 ? (
                        item.items.map((it: any, idx: number) => (
                          <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-4 px-4 font-medium text-slate-500">{idx + 1}</td>
                            <td className="py-4 px-4">
                              <p className="font-bold text-slate-800">{it.description}</p>
                              {it.long_description && (
                                <p className="text-xs text-slate-500 mt-1 whitespace-pre-wrap">{it.long_description}</p>
                              )}
                            </td>
                            <td className="py-4 px-4 font-semibold text-slate-700">{it.qty}</td>
                            <td className="py-4 px-4 font-semibold text-slate-700">{formatAmount(it.rate || 0)}</td>
                            <td className="py-4 px-4 font-semibold text-slate-700">{it.tax_name || "0.00%"}</td>
                            <td className="py-4 px-4 text-right font-black text-slate-800">
                              {formatAmount((it.qty || 0) * (it.rate || 0))}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400 italic font-medium">
                            {tr("No items found")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Totals Section */}
                <div className="flex justify-end mt-8">
                  <div className="w-72 space-y-3">
                    <div className="flex justify-between items-center text-[13px]">
                      <span className="font-bold text-slate-600">{tr("Sub Total:")}</span>
                      <span className="font-semibold text-slate-800">{formatAmount(item.subtotal || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center text-[13px]">
                      <span className="font-bold text-slate-600">{tr("Total Tax:")}</span>
                      <span className="font-semibold text-slate-800">{formatAmount(item.total_tax || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-slate-200">
                      <span className="font-black text-slate-900">{tr("Total:")}</span>
                      <span className="font-black text-blue-600 text-lg">{formatAmount(item.total || 0)}</span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-slate-200">
                      <span className="font-bold text-slate-600">{tr("Credits Used:")}</span>
                      <span className="font-semibold text-slate-800">
                        {formatAmount((item.total || 0) - (item.remaining_amount ?? item.total ?? 0))}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-slate-200 bg-green-50 p-3 rounded-lg">
                      <span className="font-black text-green-700">{tr("Credits Remaining:")}</span>
                      <span className="font-black text-green-700 text-lg">
                        {formatAmount(item.remaining_amount ?? item.total ?? 0)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Client Note (if any) */}
                {item.client_note && (
                  <div className="mt-12">
                    <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-2">{tr("Client Note")}</p>
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                      <p className="text-[13px] text-slate-600 leading-relaxed whitespace-pre-wrap break-words"><Linkify text={item.client_note} /></p>
                    </div>
                  </div>
                )}

                {/* Terms & Conditions (if any) */}
                {item.terms && (
                  <div className="mt-6">
                    <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-2">Terms &amp; Conditions</p>
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                      <p className="text-[13px] text-slate-600 leading-relaxed whitespace-pre-wrap break-words"><Linkify text={item.terms} /></p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "Invoices Credited" && (
              <div className="animate-in fade-in duration-300">
                {item.invoices_credited && item.invoices_credited.length > 0 ? (
                  <TableContainer>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-left">{tr("Invoice #")}</TableHead>
                          <TableHead className="text-left">{tr("Amount Credited")}</TableHead>
                          <TableHead className="text-left">{tr("Date")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {item.invoices_credited.map((inv: any, idx: number) => (
                          <TableRow key={idx}>
                            <TableCell className="text-blue-600 font-bold hover:underline cursor-pointer">{inv.invoice_number}</TableCell>
                            <TableCell className="font-semibold text-slate-700">{formatAmount(inv.amount || 0)}</TableCell>
                            <TableCell className="text-slate-500">{formatDate(inv.date)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : (
                  <div className="p-12 text-center bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-slate-500 font-medium">{tr("Credited Invoices Not Found")}</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === "Refunds" && (
              <div className="animate-in fade-in duration-300">
                {item.refunds && item.refunds.length > 0 ? (
                  <TableContainer>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-left">{tr("Date")}</TableHead>
                          <TableHead className="text-left">{tr("Amount")}</TableHead>
                          <TableHead className="text-left">{tr("Payment Mode")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {item.refunds.map((refund: any, idx: number) => (
                          <TableRow key={idx}>
                            <TableCell className="text-slate-500">{formatDate(refund.date)}</TableCell>
                            <TableCell className="font-semibold text-slate-700">{formatAmount(refund.amount || 0)}</TableCell>
                            <TableCell className="text-slate-700">{refund.payment_mode || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : (
                  <div className="p-12 text-center bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-slate-500 font-medium">{tr("No refunds found")}</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === "Reminders" && (
              <div className="animate-in fade-in duration-300 space-y-6">
                <div className="flex justify-end">
                  <Button 
                    className="rounded-xl font-bold shadow-lg shadow-primary/20 bg-slate-800 hover:bg-slate-900 text-white gap-2 h-10 px-6 uppercase text-[10px] tracking-widest"
                    onClick={() => {
                      setReminderForm({ ...emptyReminderForm, staff: defaultStaff() });
                      setIsReminderModalOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tr("Set Credit Note Reminder")}
                  </Button>
                </div>

                <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-muted/10 p-4 rounded-xl border border-slate-200">
                  <div className="flex items-center gap-3">
                    <Select value={reminderItemsPerPage} onValueChange={(v) => { setReminderItemsPerPage(v); setReminderPage(1); }}>
                      <SelectTrigger className="h-9 w-[80px] bg-white border-slate-200 shadow-sm rounded-lg text-xs font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["10", "25", "50", "100", "All"].map((v) => (
                          <SelectItem key={v} value={v}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button variant="outline" size="sm" className="h-9 px-4 rounded-lg font-bold text-xs gap-2 border-slate-200">
                      <Download className="h-3.5 w-3.5" />
                      {tr("Export")}
                    </Button>
                  </div>
                  <div className="relative w-full md:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder={tr("Search...")}
                      className="pl-9 h-9 bg-white border-slate-200 shadow-sm rounded-lg text-xs"
                      value={reminderSearch}
                      onChange={(e) => { setReminderSearch(e.target.value); setReminderPage(1); }}
                    />
                  </div>
                </div>

                <TableContainer>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-left">{tr("Description")}</TableHead>
                        <TableHead className="text-left">{tr("Date")}</TableHead>
                        <TableHead className="text-left">{tr("Remind")}</TableHead>
                        <TableHead className="text-left">{tr("Is notified?")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shownReminders.length > 0 ? (
                        pagedReminders.map((rem: any) => (
                          <TableRow key={rem._id}>
                            <TableCell className="text-slate-700 font-medium">{rem.description}</TableCell>
                            <TableCell className="text-slate-500">{formatDateTime(rem.date)}</TableCell>
                            <TableCell className="text-slate-700">{rem.staff ? `${rem.staff.firstname || ""} ${rem.staff.lastname || ""}`.trim() : "—"}</TableCell>
                            <TableCell className="text-slate-700">
                              <Badge variant="outline" className={cn("text-[10px] uppercase tracking-widest", rem.isnotified ? "border-emerald-200 text-emerald-600 bg-emerald-50" : "border-slate-200 text-slate-500 bg-slate-50")}>
                                {rem.isnotified ? "Yes" : "No"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableEmpty colSpan={4}>{tr("No entries found")}</TableEmpty>
                      )}
                    </TableBody>
                  </Table>
                  <TablePagination page={safeReminderPage} pageSize={reminderSize} total={shownReminders.length} onPageChange={setReminderPage} />
                </TableContainer>
              </div>
            )}

          </div>
        )}
      </div>

      {/* Reminder Modal — the shared reminder form, saved for real (rel_type "credit_note") */}
      <LeadReminderModal
        open={isReminderModalOpen}
        onOpenChange={(open) => {
          setIsReminderModalOpen(open);
          if (!open) setReminderForm(emptyReminderForm);
        }}
        formData={reminderForm}
        setFormData={setReminderForm}
        staffOptions={reminderStaffOptions}
        onSave={() => createCnReminder.mutate()}
        isPending={createCnReminder.isPending}
        relType="credit_note"
        title="Set Credit Note Reminder"
      />

      {/* Apply to Invoice Modal */}
      <Dialog open={isApplyInvoiceModalOpen} onOpenChange={(open) => { setIsApplyInvoiceModalOpen(open); if (!open) setApplyAmounts({}); }}>
        <DialogContent className="max-w-xl rounded-2xl p-6 border-none shadow-2xl bg-white">
          <DialogHeader className="mb-4">
            <DialogTitle className="text-xl font-black text-slate-900 tracking-tight">{tr("Apply to Invoice")}</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-2 flex justify-between items-center text-xs">
              <span className="font-bold text-slate-600">{tr("Available Credits:")}</span>
              <span className="font-black text-green-700 text-sm">{formatAmount(item.remaining_amount ?? item.total ?? 0)}</span>
            </div>
            
            {item.available_invoices && item.available_invoices.length > 0 ? (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-left">{tr("Invoice #")}</TableHead>
                      <TableHead className="text-left">{tr("Date")}</TableHead>
                      <TableHead className="text-left">{tr("Total")}</TableHead>
                      <TableHead className="text-left">{tr("Paid")}</TableHead>
                      <TableHead className="text-left">{tr("Balance")}</TableHead>
                      <TableHead className="text-left">{tr("Apply")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {item.available_invoices.map((inv: any, idx: number) => (
                      <TableRow key={idx}>
                        <TableCell className="font-bold text-blue-600">{inv.number}</TableCell>
                        <TableCell className="text-slate-500">{formatDate(inv.date)}</TableCell>
                        <TableCell className="font-semibold text-slate-700">{formatAmount(inv.total || 0)}</TableCell>
                        <TableCell className="font-semibold text-emerald-600">{formatAmount(inv.amount_paid || 0)}</TableCell>
                        <TableCell className="font-bold text-rose-600">{formatAmount(inv.balance_due || 0)}</TableCell>
                        <TableCell>
                           <Input 
                             type="number" 
                             placeholder="0.00" 
                             className="h-8 text-xs w-28" 
                             value={applyAmounts[inv._id] || ""}
                             onChange={(e) => setApplyAmounts({ ...applyAmounts, [inv._id]: e.target.value })}
                             max={Math.min(item.remaining_amount ?? item.total ?? 0, inv.balance_due || 0)}
                             min={0}
                           />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-slate-500 font-medium text-sm">{tr("There are no available invoices for this customer.")}</p>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-slate-100">
            <Button variant="outline" className="rounded-xl font-bold px-6 h-10 text-slate-500" onClick={() => { setApplyAmounts({}); setIsApplyInvoiceModalOpen(false); }} disabled={isApplying}>
              {tr("Close")}
            </Button>
            {item.available_invoices && item.available_invoices.length > 0 && (
              <Button 
                className="rounded-xl font-bold shadow-lg shadow-primary/20 px-8 h-10 bg-slate-900 hover:bg-slate-800 text-white gap-2"
                onClick={handleApplyCredits}
                disabled={isApplying}
              >
                {isApplying ? "Applying..." : "Apply"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Email Modal */}
      <Dialog open={isEmailModalOpen} onOpenChange={(open) => { setIsEmailModalOpen(open); if (!open) setEmailForm({ to: "", cc: "", subject: "", body: "", attachPdf: true }); }}>
        <DialogContent className="max-w-3xl rounded-2xl p-0 border-none shadow-2xl bg-white overflow-hidden flex flex-col h-[80vh]">
          <DialogHeader className="p-6 pb-4 border-b border-slate-100">
            <DialogTitle className="text-xl font-black text-slate-900 tracking-tight">{tr("Send Email")}</DialogTitle>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="grid grid-cols-[80px_1fr] items-center gap-4">
              <label className="text-[13px] font-bold text-slate-700 text-right">{tr("To")}</label>
              <Input 
                value={emailForm.to}
                onChange={(e) => setEmailForm({ ...emailForm, to: e.target.value })}
                className="h-10 rounded-xl border-slate-200 shadow-sm"
                placeholder="customer@example.com"
              />
            </div>
            
            <div className="grid grid-cols-[80px_1fr] items-center gap-4">
              <label className="text-[13px] font-bold text-slate-700 text-right">{tr("CC")}</label>
              <Input 
                value={emailForm.cc}
                onChange={(e) => setEmailForm({ ...emailForm, cc: e.target.value })}
                className="h-10 rounded-xl border-slate-200 shadow-sm"
              />
            </div>
            
            <div className="grid grid-cols-[80px_1fr] items-center gap-4">
              <label className="text-[13px] font-bold text-slate-700 text-right">{tr("Subject")}</label>
              <Input 
                value={emailForm.subject}
                onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })}
                className="h-10 rounded-xl border-slate-200 shadow-sm"
                defaultValue={`Credit Note ${item.number || ''}`}
              />
            </div>

            <div className="grid grid-cols-[80px_1fr] gap-4">
              <div />
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 text-[13px] font-bold text-slate-700 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={emailForm.attachPdf}
                    onChange={(e) => setEmailForm({ ...emailForm, attachPdf: e.target.checked })}
                    className="rounded text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer"
                  />
                  {tr("Attach Invoice PDF")}
                </label>
                <Button variant="link" className="h-auto p-0 text-[13px] font-bold text-blue-600">
                  {tr("Preview Email Template")}
                </Button>
              </div>
            </div>

            <div className="mt-6">
              <RichTextEditor
                value={emailForm.body}
                onChange={(html) => setEmailForm((prev) => ({ ...prev, body: html }))}
                placeholder={tr("Type your email content here...")}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 p-6 border-t border-slate-100 bg-slate-50">
            <Button variant="outline" className="rounded-xl font-bold px-6 h-10 text-slate-500" onClick={() => { setIsEmailModalOpen(false); setEmailForm({ to: "", cc: "", subject: "", body: "", attachPdf: true }); }}>
              {tr("Close")}
            </Button>
            <Button 
              className="rounded-xl font-bold shadow-lg shadow-primary/20 px-8 h-10 bg-slate-900 hover:bg-slate-800 text-white" 
              onClick={() => {
                toast({ title: tr("Email Sent"), description: tr("Your email has been sent successfully."), className: "bg-emerald-600 text-white border-none" });
                setIsEmailModalOpen(false);
                setEmailForm({ to: "", cc: "", subject: "", body: "", attachPdf: true });
              }}
            >
              {tr("Send Email")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CreditNotes;
