import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Search, Zap } from "lucide-react";
import { formatDate } from "@/lib/dateFormat";
import { TableActions } from "@/components/TableActions";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useOpenCreateModal } from "@/hooks/useOpenCreateModal";
import { usePermissions } from "@/hooks/usePermissions";
import { contractService } from "@/api/services/contract.service";
import { customerService } from "@/api/services/customer.service";
import { ExportButton } from "@/components/ui/export-button";
import { ImportDialog, type ImportColumn } from "@/components/ui/import-dialog";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { TableContainer, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty, TablePagination, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/components/ui/table";
import { useCurrency } from "@/context/CurrencyContext";
import { defaultPageSize } from "@/lib/tablePageSize";
import { useTableSort, sortRows } from "@/lib/tableSort";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, ruleFilterParams, type FilterField } from "@/components/ui/rule-filter";
import { staffService } from "@/api/services/staff.service";

const statusColors: Record<string, string> = {
  Active:
    "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400",
  Draft: "bg-muted text-muted-foreground border-border",
  Expired:
    "bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400",
  Signed: "bg-primary/10 text-primary border-primary/20",
};

// Import popup columns = sample-file headers the backend's importContracts reads.
const CONTRACT_IMPORT_COLUMNS: ImportColumn[] = [
  { key: "Company", sample: "Existing Customer Name", required: true, aliases: ["Company Name", "Customer", "Client", "Party Name"] },
  { key: "Subject", sample: "Annual Maintenance Contract", required: true, aliases: ["Contract Name", "Title", "Contract"] },
  { key: "Contract Value", sample: 120000, aliases: ["Value", "Amount", "contract_value"] },
  { key: "Contract Type", sample: "AMC", aliases: ["Type", "contract_type"] },
  { key: "Start Date", sample: "2026-12-01", aliases: ["datestart", "From"] },
  { key: "End Date", sample: "2027-11-30", aliases: ["dateend", "To", "Expiry Date"] },
  { key: "Description", sample: "Yearly support and service", core: false, aliases: ["Details", "Notes"] },
  { key: "Signed", sample: "Yes", core: false, aliases: ["is_signed", "Is Signed"] },
];

// Contracts table columns the header arrow can sort by.
const CONTRACT_SORT_KEYS = new Set(["subject", "customer", "value", "status", "start", "end"]);
// Status order used by the backend too: Active → Expired → Signed.
const CONTRACT_STATUS_ORDER: Record<string, number> = { Active: 1, Expired: 2, Signed: 3 };

const contractStatus = (c: any) => {
  if (c.is_signed) return "Signed";
  if (c.dateend && new Date(c.dateend) < new Date()) return "Expired";
  return "Active";
};

// What each column is sorted by when every contract is already loaded ("All"
// mode, export) — the same values the backend sorts by.
const contractSortValue = (c: any, key: string): unknown => {
  switch (key) {
    case "subject": return c.subject;
    case "customer": return c.client?.company;
    case "value": return c.contract_value === null || c.contract_value === undefined || c.contract_value === "" ? null : Number(c.contract_value);
    case "status": return CONTRACT_STATUS_ORDER[contractStatus(c)];
    case "start": return c.datestart;
    case "end": return c.dateend;
    default: return null;
  }
};

const Contracts = () => {
  const [clients, setClients] = useState<any[]>([]);
  const [editItem, setEditItem] = useState<any | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  useOpenCreateModal(() => setIsAddOpen(true));
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);
  const [itemsPerPage, setItemsPerPage] = useState(() => String(defaultPageSize(10)));
  const [currentPage, setCurrentPage] = useState(1);
  // "Filter" button rules: run on the server (paged and "All" mode alike).
  const [ruleFilter, setRuleFilterRaw] = useRuleFilter("contracts");
  const setRuleFilter = (v: any) => { setRuleFilterRaw(v); setCurrentPage(1); };
  // Table header arrows (?sort=&dir=): the backend sorts paged lists, "All" mode sorts here.
  const tableSort = useTableSort((k) => CONTRACT_SORT_KEYS.has(k));
  const sortContractRows = (rows: any[]) =>
    tableSort.key ? sortRows(rows, (c) => contractSortValue(c, tableSort.key as string), tableSort.dir) : rows;
  useEffect(() => {
    setCurrentPage(1);
  }, [tableSort.key, tableSort.dir]);
  const { toast } = useToast();
  const { can } = usePermissions();
  const { formatAmount } = useCurrency();
  const [selectedContracts, setSelectedContracts] = useState<string[]>([]);
  const [bulkActionOpen, setBulkActionOpen] = useState(false);
  const [bulkState, setBulkState] = useState({ massDelete: false });
  const [isBulkLoading, setIsBulkLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const queryClient = useQueryClient();

  // Server-paginated once a finite page size is chosen; "All" keeps the
  // legacy full fetch, filtered client-side exactly as this page always has
  // — same split used on Invoices/Leads/Projects.
  const { data: contractsResult, isLoading: loading } = useQuery({
    queryKey: ["contracts", itemsPerPage, currentPage, debouncedSearch, ruleFilter, tableSort.key, tableSort.dir],
    queryFn: async () => {
      if (itemsPerPage === "All") {
        const response = await contractService.getContracts(ruleFilterParams(ruleFilter).filters ? ruleFilterParams(ruleFilter) : undefined);
        const rows: any[] = Array.isArray(response) ? response : response?.data || [];
        const q = debouncedSearch.toLowerCase();
        const rowsFiltered = sortContractRows(rows.filter((c: any) =>
          (c.subject || "").toLowerCase().includes(q) ||
          (c.client?.company || "").toLowerCase().includes(q) ||
          String(c.contract_value ?? "").toLowerCase().includes(q)
        ));
        return { rows: rowsFiltered, total: rowsFiltered.length, pages: 1 };
      }

      const res: any = await contractService.getContracts({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch || undefined,
        ...ruleFilterParams(ruleFilter),
        sort: tableSort.key || undefined,
        dir: tableSort.key ? tableSort.dir : undefined,
      });
      if (Array.isArray(res)) return { rows: [], total: 0, pages: 1 };
      return { rows: res?.data ?? [], total: res?.total ?? 0, pages: res?.pages ?? 1 };
    },
  });
  const contracts: any[] = contractsResult?.rows ?? [];

  useEffect(() => {
    customerService.getAll().then((data: any) => setClients(data || [])).catch(() => {});
  }, []);

  // Fields of the "Filter" button (Backend contract_controller CONTRACT_FILTER_FIELDS).
  const { data: filterStaff = [] } = useQuery<any[]>({ queryKey: ["staff"], queryFn: staffService.getAll, staleTime: 5 * 60 * 1000 });
  const contractFilterFields: FilterField[] = useMemo(() => {
    const staffOpts = (Array.isArray(filterStaff) ? filterStaff : []).map((s: any) => ({ value: String(s._id), label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.email }));
    return [
      { key: "subject", label: "Subject", type: "text" },
      { key: "client", label: "Customer", type: "select", options: (Array.isArray(clients) ? clients : []).map((c: any) => ({ value: String(c._id), label: c.company })) },
      { key: "contract_type", label: "Contract Type", type: "text" },
      { key: "contract_value", label: "Contract Value", type: "number" },
      { key: "datestart", label: "Start Date", type: "date" },
      { key: "dateend", label: "End Date", type: "date" },
      { key: "is_signed", label: "Signed", type: "select", options: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }] },
      { key: "signed_at", label: "Signed Date", type: "date" },
      { key: "signer_email", label: "Signer Email", type: "text" },
      { key: "description", label: "Description", type: "text" },
      { key: "createdAt", label: "Created Date", type: "date" },
      { key: "created_by", label: "Created By", type: "select", options: staffOpts },
      { key: "expired", label: "Expired", type: "preset" },
      { key: "ending_this_month", label: "Ending this month", type: "preset" },
      { key: "not_signed", label: "Not signed", type: "preset" },
      { key: "active_now", label: "Active now", type: "preset" },
      { key: "created_by_me", label: "Created by me", type: "preset" },
    ];
  }, [clients, filterStaff]);

  // Export is a one-off action, not the on-screen table — it fetches the
  // full filtered set on demand rather than paginating.
  const loadAllFilteredContracts = async () => {
    const response = await contractService.getContracts(ruleFilterParams(ruleFilter).filters ? ruleFilterParams(ruleFilter) : undefined);
    const rows: any[] = Array.isArray(response) ? response : response?.data || [];
    const q = debouncedSearch.toLowerCase();
    return sortContractRows(rows.filter((c: any) =>
      (c.subject || "").toLowerCase().includes(q) ||
      (c.client?.company || "").toLowerCase().includes(q) ||
      String(c.contract_value ?? "").toLowerCase().includes(q)
    ));
  };

  // The table already shows exactly one server-paginated page — no further
  // client-side slicing needed.
  const paginatedContracts = contracts;
  const filteredTotal = contractsResult?.total ?? 0;
  const totalContractPages = contractsResult?.pages ?? 1;
  const safeContractPage = Math.min(currentPage, totalContractPages);
  const contractPageSize = itemsPerPage === "All" ? (paginatedContracts.length || 1) : parseInt(itemsPerPage);
  const allContractPageSelected = paginatedContracts.length > 0 && paginatedContracts.every((item: any) => selectedContracts.includes(item._id));

  const handleSelectAll = (checked: boolean) => {
    const pageIds = paginatedContracts.map((item: any) => item._id);
    if (checked) setSelectedContracts(prev => [...new Set([...prev, ...pageIds])]);
    else setSelectedContracts(prev => prev.filter((id: string) => !pageIds.includes(id)));
  };

  const handleBulkAction = async () => {
    if (selectedContracts.length === 0) {
      toast({ title: tr("Error"), description: tr("No items selected.")});
      return;
    }
    setIsBulkLoading(true);
    try {
      if (bulkState.massDelete) {
        await contractService.bulkDeleteContracts(selectedContracts);
        toast({ title: tr("Success"), description: `Deleted ${selectedContracts.length} items.` });
        queryClient.invalidateQueries({ queryKey: ["contracts"] });
      }
      setSelectedContracts([]);
      setBulkActionOpen(false);
      setBulkState({ massDelete: false });
    } catch {
      toast({ title: tr("Error"), description: tr("Failed to perform bulk action.")});
    } finally {
      setIsBulkLoading(false);
    }
  };

  // Form State
  const [formData, setFormData] = useState({
    client: "",
    subject: "",
    contract_value: "",
    contract_type: "",
    datestart: "",
    dateend: "",
    description: "",
  });

  const handleImportData = async (rows: Record<string, any>[]) => {
    setIsImporting(true);
    try {
      const result: any = await contractService.importContracts(rows);
      const count = result?.count ?? 0;
      const skipped = result?.skipped ?? 0;
      toast({
        title: count === 0 ? "No Contracts Imported" : "Import Successful",
        description: count === 0 ? "No rows matched an existing client and subject." : `Imported ${count} contract(s)${skipped ? `, skipped ${skipped} invalid row(s)` : ""}.`,
        variant: count === 0 ? "destructive" : "default",
      });
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
    } catch (error: any) {
      toast({ title: tr("Import Failed"), description: error?.response?.data?.message || error.message, variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await contractService.deleteContract(id);
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
      toast({ title: tr("Deleted"), description: tr("Contract deleted.") });
    } catch (error) {
      toast({ title: tr("Error"), description: tr("Failed to delete."), variant: "destructive" });
    }
  };

  const handleCreate = async () => {
    if (!formData.client || !formData.subject) {
      toast({ title: tr("Error"), description: tr("Client and Subject are required."), variant: "destructive" });
      return;
    }
    try {
      const dataToSubmit = {
        ...formData,
        contract_value: Number(formData.contract_value) || 0
      };
      await contractService.createContract(dataToSubmit);
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
      toast({ title: tr("Created"), description: tr("Contract created successfully.") });
      setIsAddOpen(false);
      setFormData({
        client: "",
        subject: "",
        contract_value: "",
        contract_type: "",
        datestart: "",
        dateend: "",
        description: "",
      });
    } catch (error) {
      console.error("Create error:", error);
      toast({ title: tr("Error"), description: tr("Failed to create contract."), variant: "destructive" });
    }
  };

  const handleUpdate = async () => {
    try {
      const dataToSubmit = {
        subject: editItem.subject,
        contract_value: Number(editItem.contract_value) || 0,
        contract_type: editItem.contract_type,
        datestart: editItem.datestart,
        dateend: editItem.dateend,
        description: editItem.description,
      };
      await contractService.updateContract(editItem._id, dataToSubmit);
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
      toast({ title: tr("Updated"), description: tr("Contract updated successfully.") });
      setEditItem(null);
    } catch (error) {
      console.error("Update error:", error);
      toast({ title: tr("Error"), description: tr("Failed to update contract."), variant: "destructive" });
    }
  };

  const getStatus = contractStatus;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{tr("Contracts")}</h1>
            <p className="text-muted-foreground">
              {tr("Manage customer contracts and agreements")}
            </p>
          </div>
          {can("Contracts", "Create") && (
            <Dialog open={isAddOpen} onOpenChange={(open) => {
              setIsAddOpen(open);
              // discard unsaved values when closed without saving
              if (!open) setFormData({ client: "", subject: "", contract_value: "", contract_type: "", datestart: "", dateend: "", description: "" });
            }}>
              <DialogTrigger asChild>
                <Button className="rounded-xl font-black gap-2 shadow-lg shadow-primary/20 px-6 h-11 uppercase text-xs tracking-widest">
                  <Plus className="h-4 w-4" />
                  {tr("New Contract")}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{tr("Add Contract")}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-2 max-h-[70vh] overflow-y-auto">
                  <div className="space-y-2">
                    <Label>{tr("Customer *")}</Label>
                    <Select value={formData.client} onValueChange={(val) => setFormData({ ...formData, client: val })}>
                      <SelectTrigger>
                        <SelectValue placeholder={tr("Select customer")} />
                      </SelectTrigger>
                      <SelectContent>
                        {clients.map(c => (
                          <SelectItem key={c._id} value={c._id}>{c.company || c.firstname}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{tr("Subject *")}</Label>
                    <Input placeholder={tr("Contract subject")} value={formData.subject} onChange={(e) => setFormData({ ...formData, subject: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>{tr("Contract Value")}</Label>
                      <Input type="number" placeholder="0.00" value={formData.contract_value} onChange={(e) => setFormData({ ...formData, contract_value: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label>{tr("Contract Type")}</Label>
                      <Select value={formData.contract_type} onValueChange={(val) => setFormData({ ...formData, contract_type: val })}>
                        <SelectTrigger>
                          <SelectValue placeholder={tr("Select type")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Fixed">{tr("Fixed Price")}</SelectItem>
                          <SelectItem value="Hourly">{tr("Hourly")}</SelectItem>
                          <SelectItem value="Retainer">{tr("Retainer")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>{tr("Start Date")}</Label>
                      <Input type="date" value={formData.datestart} onChange={(e) => setFormData({ ...formData, datestart: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label>{tr("End Date")}</Label>
                      <Input type="date" value={formData.dateend} onChange={(e) => setFormData({ ...formData, dateend: e.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>{tr("Description")}</Label>
                    <Textarea placeholder={tr("Contract description...")} rows={3} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
                  </div>
                  <Button className="w-full" onClick={handleCreate}>{tr("Save Contract")}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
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
            <Dialog open={bulkActionOpen} onOpenChange={(open) => {
              if (open && selectedContracts.length === 0) {
                toast({ title: tr("Error"), description: tr("Please select at least one item first.")});
                return;
              }
              setBulkState({ massDelete: false }); // clear unsaved bulk choices on open/close
              setBulkActionOpen(open);
            }}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="h-11 px-6 rounded-xl gap-2 font-black uppercase text-[10px] tracking-widest bg-slate-50 border-slate-200 text-slate-700">
                  <Zap className="h-3.5 w-3.5 text-primary" />
                  {tr("Bulk Actions")}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md bg-white">
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold">{tr("Bulk Actions")}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="mass_delete"
                      className="border-red-200 data-[state=checked]:bg-red-500 data-[state=checked]:border-red-500"
                      checked={bulkState.massDelete}
                      onCheckedChange={(checked) => setBulkState({...bulkState, massDelete: checked as boolean})}
                    />
                    <Label htmlFor="mass_delete" className="text-sm font-semibold text-red-600">{tr("Mass Delete")}</Label>
                  </div>
                </div>
                <DialogFooter className="gap-2 sm:gap-0">
                  <Button variant="ghost" onClick={() => setBulkActionOpen(false)} className="font-bold uppercase tracking-widest text-[10px]">{tr("Close")}</Button>
                  <Button onClick={handleBulkAction} disabled={isBulkLoading} className="font-bold uppercase tracking-widest text-[10px]">
                    {isBulkLoading ? "Processing..." : "Confirm"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <ExportButton 
              data={loadAllFilteredContracts}
              filename="contracts" 
              columns={[
                { header: "Title", key: "subject" },
                { header: "Customer", key: (c) => c.client?.company || c.client?.firstname || "Unknown" },
                { header: "Value", key: "contract_value" },
                { header: "Status", key: getStatus },
                { header: "Start", key: "datestart" },
                { header: "End", key: "dateend" }
              ]}
            />
            <ImportDialog
              title="Import Contracts"
              triggerLabel="Import"
              columns={CONTRACT_IMPORT_COLUMNS}
              onData={handleImportData}
              loading={isImporting}
              templateFilename="contracts_sample_import.xlsx"
              sheetName="Contracts"
              mappingNote="'Company' must match an existing customer's company name. Dates as YYYY-MM-DD; Signed: Yes / No."
            />
          </div>
          <div className="flex w-full items-center gap-2 md:w-auto">
            <RuleFilter moduleKey="contracts" fields={contractFilterFields} value={ruleFilter} onChange={setRuleFilter} />
            <div className="relative min-w-0 flex-1 md:w-64 md:flex-none">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder={tr("Search contracts...")}
                className="pl-9 h-9 bg-background border-none shadow-sm rounded-lg text-xs"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              />
            </div>
          </div>
        </div>
        <TableContainer>
              <Table className="min-w-[800px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8">
                      <input
                        type="checkbox"
                        className="rounded border-border"
                        checked={allContractPageSelected}
                        onChange={(e) => handleSelectAll(e.target.checked)}
                      />
                    </TableHead>
                    <TableHead {...tableSort.headProps("subject")}>{tr("Title")}</TableHead>
                    <TableHead {...tableSort.headProps("customer")}>{tr("Customer")}</TableHead>
                    <TableHead {...tableSort.headProps("value")}>{tr("Value")}</TableHead>
                    <TableHead {...tableSort.headProps("status")}>{tr("Status")}</TableHead>
                    <TableHead {...tableSort.headProps("start")}>{tr("Start")}</TableHead>
                    <TableHead {...tableSort.headProps("end")}>{tr("End")}</TableHead>
                    <TableHead className={STICKY_ACTION_HEAD}>{tr("Actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <SkeletonTableRows rows={6} colSpan={8} />
                  ) : paginatedContracts.length === 0 ? (
                    <TableEmpty colSpan={8}>{tr("No contracts found.")}</TableEmpty>
                  ) : paginatedContracts.map((c) => (
                    <TableRow
                      key={c._id}
                      className={selectedContracts.includes(c._id) ? 'bg-primary/5' : ''}
                    >
                      <TableCell>
                        <input
                          type="checkbox"
                          className="rounded border-border"
                          checked={selectedContracts.includes(c._id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedContracts(prev => [...prev, c._id]);
                            else setSelectedContracts(prev => prev.filter(id => id !== c._id));
                          }}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{c.subject}</TableCell>
                      <TableCell>{c.client?.company || c.client?.firstname || "Unknown"}</TableCell>
                      <TableCell className="font-medium">
                        {formatAmount(c.contract_value || 0)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={statusColors[getStatus(c)] || statusColors.Active}>
                          {getStatus(c)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {c.datestart ? formatDate(c.datestart) : "-"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {c.dateend ? formatDate(c.dateend) : "-"}
                      </TableCell>
                      <TableCell className={STICKY_ACTION_CELL}>
                        <TableActions
                          onView={() => window.open(`/admin/contracts/view/${c._id}`, "_blank")}
                          onEdit={
                            can("Contracts", "Edit") ? () => setEditItem(c) : undefined
                          }
                          onDelete={
                            can("Contracts", "Delete")
                              ? () => handleDelete(c._id)
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination page={safeContractPage} pageSize={contractPageSize} total={filteredTotal} onPageChange={setCurrentPage} />
        </TableContainer>
      </div>


      <Dialog open={!!editItem} onOpenChange={() => setEditItem(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{tr("Edit Contract")}</DialogTitle></DialogHeader>
          {editItem && (<div className="space-y-4 pt-2 max-h-[70vh] overflow-y-auto">
            <div className="space-y-2">
              <Label>{tr("Customer")}</Label>
              <p className="text-sm font-medium text-muted-foreground px-3 py-2 rounded-lg bg-muted/40">
                {editItem.client?.company || editItem.client?.firstname || "Unknown"}
              </p>
            </div>
            <div className="space-y-2"><Label>{tr("Subject")}</Label><Input value={editItem.subject || ""} onChange={(e) => setEditItem({...editItem, subject: e.target.value})} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2"><Label>{tr("Contract Value")}</Label><Input type="number" value={editItem.contract_value || ""} onChange={(e) => setEditItem({...editItem, contract_value: e.target.value})} /></div>
              <div className="space-y-2">
                <Label>{tr("Contract Type")}</Label>
                <Select value={editItem.contract_type || ""} onValueChange={(val) => setEditItem({...editItem, contract_type: val})}>
                  <SelectTrigger>
                    <SelectValue placeholder={tr("Select type")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Fixed">{tr("Fixed Price")}</SelectItem>
                    <SelectItem value="Hourly">{tr("Hourly")}</SelectItem>
                    <SelectItem value="Retainer">{tr("Retainer")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2"><Label>{tr("Start Date")}</Label><Input type="date" value={editItem.datestart?.substring(0, 10) || ""} onChange={(e) => setEditItem({...editItem, datestart: e.target.value})} /></div>
              <div className="space-y-2"><Label>{tr("End Date")}</Label><Input type="date" value={editItem.dateend?.substring(0, 10) || ""} onChange={(e) => setEditItem({...editItem, dateend: e.target.value})} /></div>
            </div>
            <div className="space-y-2">
              <Label>{tr("Description")}</Label>
              <Textarea rows={3} value={editItem.description || ""} onChange={(e) => setEditItem({...editItem, description: e.target.value})} />
            </div>
            <Button className="w-full" onClick={handleUpdate}>{tr("Save Changes")}</Button>
          </div>)}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default Contracts;
