import { useState, useMemo, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileJson,
  FileType,
  Printer,
  ExternalLink,
  Edit,
  Trash2,
  Users,
  Filter,
  LayoutGrid
} from "lucide-react";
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
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { projectService } from "@/api/services/project.service";
import { staffService } from "@/api/services/staff.service";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useNavigate } from "react-router-dom";
import { formatDate } from "@/lib/dateFormat";
import { TableActions } from "@/components/TableActions";
import { TwoStepDeleteDialog } from "@/components/shared/TwoStepDeleteDialog";
import { MemberAvatars } from "@/components/shared/MemberAvatars";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";
import { isTrinetraPilotUser } from "@/lib/trinetraPilot";
import { htmlToPlainText } from "@/lib/richText";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty, TablePagination, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/components/ui/table";
import { defaultPageSize } from "@/lib/tablePageSize";
import { useTableSort, sortRows } from "@/lib/tableSort";
import { tr } from "@/lib/i18nText";
import { DateFilter } from "@/components/ui/date-filter";
import { ALL_DATES, dateFilterParams, inDateFilter, type DateFilterValue } from "@/lib/dateRange";
import { RuleFilter, useRuleFilter, ruleFilterParams, type FilterField } from "@/components/ui/rule-filter";
import { customerService } from "@/api/services/customer.service";

const statusConfig = [
  { id: 1, label: "Not Started", color: "bg-slate-100 text-slate-700 border-slate-200" },
  { id: 2, label: "In Progress", color: "bg-primary/10 text-primary border-primary/20" },
  { id: 3, label: "On Hold", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  { id: 5, label: "Cancelled", color: "bg-red-50 text-red-700 border-red-200" },
  { id: 4, label: "Finished", color: "bg-green-50 text-green-700 border-green-200" },
];

// Columns of the projects table that have a header sort arrow (backend:
// project_controller PROJECT_SORT_COLUMNS). Members has none (it shows no
// real data yet).
const PROJECT_SORT_KEYS = new Set(["name", "customer", "branch", "tags", "start", "deadline", "status"]);

// What each column is sorted by when every project is already loaded ("All"
// mode, export) — the same values the backend sorts by. Status follows the
// order of statusConfig (an unknown status shows as "Not Started").
const projectSortValue = (p: any, key: string): unknown => {
  switch (key) {
    case "name": return p.name;
    case "customer": return p.clientid?.company;
    case "branch": return typeof p.branch === "object" ? p.branch?.name : p.branch;
    case "tags": return Array.isArray(p.tags) ? p.tags[0] : p.tags;
    case "start": return p.start_date;
    case "deadline": return p.deadline;
    case "status": return Math.max(statusConfig.findIndex((s) => s.id === p.status), 0);
    default: return null;
  }
};

const Projects = () => {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);
  const [activeStatus, setActiveStatus] = useState<number | "all">("all");
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(ALL_DATES); // by start date
  const [itemsPerPage, setItemsPerPage] = useState(() => defaultPageSize(25));
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  // Delete always asks twice (TwoStepDeleteDialog): one project from the row,
  // or the selected projects from Bulk Actions > Mass Delete.
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | "bulk" | null>(null);
  const [bulkActionOpen, setBulkActionOpen] = useState(false);
  const emptyBulkState = { massDelete: false, status: "", assignStaff: [] as string[], replaceMembers: false };
  const [bulkState, setBulkState] = useState(emptyBulkState);
  const [isBulkLoading, setIsBulkLoading] = useState(false);
  const queryClient = useQueryClient();
  // Same login-only staff list the task form uses; loaded only once Bulk Actions opens.
  const { data: assignableStaff = [] } = useQuery<any[]>({
    queryKey: ["staff-assignable"],
    queryFn: staffService.getAssignable,
    enabled: bulkActionOpen,
  });
  const assignStaffOptions = useMemo(
    () => (Array.isArray(assignableStaff) ? assignableStaff : [])
      .filter((s: any) => s.active !== false)
      .map((s: any) => ({ label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.email, value: String(s._id) })),
    [assignableStaff],
  );
  const { can, user, isModuleEnabled } = usePermissions();
  const isPilot = isTrinetraPilotUser(user?.email);
  // Branch is sourced from the HRMS module — only show it when the
  // tenant's plan actually includes HRMS, even for a pilot-flagged user.
  const canUseBranch = isPilot && isModuleEnabled("hrms");
  const navigate = useNavigate();
  const tableSort = useTableSort((k) => PROJECT_SORT_KEYS.has(k));
  // "Filter" button (Perfex style): rules run in the API (?filters=).
  const [ruleFilter, setRuleFilter] = useRuleFilter("projects");
  useEffect(() => {
    setCurrentPage(1);
  }, [tableSort.key, tableSort.dir, ruleFilter]);
  const { data: staff = [] } = useQuery<any[]>({ queryKey: ["staff"], queryFn: staffService.getAll, staleTime: 5 * 60 * 1000 });
  const { data: filterCustomers = [] } = useQuery<any[]>({
    queryKey: ["customers-filter-options"],
    queryFn: async () => { const r: any = await customerService.getAll(); return Array.isArray(r) ? r : r?.data || []; },
    staleTime: 5 * 60 * 1000,
  });
  const projectFilterFields: FilterField[] = useMemo(() => [
    { key: "name", label: "Project Name", type: "text" },
    { key: "description", label: "Description", type: "text" },
    { key: "tags", label: "Tags", type: "text" },
    { key: "branch", label: "Branch", type: "text" },
    { key: "status", label: "Status", type: "select", options: statusConfig.map((s) => ({ value: String(s.id), label: s.label })) },
    { key: "billing_type", label: "Billing Type", type: "select", options: [{ value: "1", label: "Fixed Rate" }, { value: "2", label: "Project Hours" }, { value: "3", label: "Task Hours" }] },
    { key: "clientid", label: "Customer", type: "select", options: filterCustomers.map((c: any) => ({ value: String(c._id), label: c.company })) },
    { key: "team", label: "Members", type: "select", options: (Array.isArray(staff) ? staff : []).map((s: any) => ({ value: String(s._id), label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.email })) },
    { key: "created_by", label: "Created By", type: "select", options: (Array.isArray(staff) ? staff : []).map((s: any) => ({ value: String(s._id), label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.email })) },
    { key: "start_date", label: "Start Date", type: "date" },
    { key: "deadline", label: "Deadline", type: "date" },
    { key: "createdAt", label: "Created Date", type: "date" },
    { key: "progress", label: "Progress %", type: "number" },
    { key: "project_cost", label: "Total Rate", type: "number" },
    { key: "project_rate_per_hour", label: "Rate Per Hour", type: "number" },
    { key: "estimated_hours", label: "Estimated Hours", type: "number" },
    { key: "my_projects", label: "My projects", type: "preset" },
    { key: "overdue", label: "Deadline passed", type: "preset" },
    { key: "no_deadline", label: "No deadline", type: "preset" },
    { key: "no_members", label: "No members", type: "preset" },
    { key: "pinned", label: "Pinned", type: "preset" },
    { key: "started_today", label: "Starts today", type: "preset" },
  ], [staff, filterCustomers]);
  const sortProjectRows = (rows: any[]) =>
    tableSort.key ? sortRows(rows, (p) => projectSortValue(p, tableSort.key as string), tableSort.dir) : rows;

  // Server-paginated once a finite page size is chosen; "All" (itemsPerPage
  // >= 999999) keeps the legacy full fetch, filtered client-side exactly as
  // this page always has — same split used on Invoices/Leads/Items.
  const { data: projectsResult, isLoading } = useQuery({
    queryKey: ["projects", itemsPerPage, currentPage, debouncedSearch, activeStatus, dateFilter, ruleFilter, tableSort.key, tableSort.dir],
    queryFn: async () => {
      if (itemsPerPage >= 999999) {
        const rp = ruleFilterParams(ruleFilter);
        const response = await projectService.getAll(rp.filters ? rp : undefined);
        const rows: any[] = Array.isArray(response) ? response : response?.data || [];
        const q = debouncedSearch.toLowerCase();
        const rowsFiltered = rows.filter((p: any) => {
          const branchName = typeof p.branch === "object" ? (p.branch?.name || "") : (p.branch || "");
          const matchesSearch =
            !q ||
            (p.name || "").toLowerCase().includes(q) ||
            (p.description || "").toLowerCase().includes(q) ||
            (p.clientid?.company || "").toLowerCase().includes(q) ||
            (Array.isArray(p.tags) ? p.tags.join(" ") : (p.tags || "")).toLowerCase().includes(q) ||
            branchName.toLowerCase().includes(q);
          const matchesStatus = activeStatus === "all" || p.status === activeStatus;
          return matchesSearch && matchesStatus && inDateFilter(p.start_date, dateFilter);
        });
        const aggMap = new Map<number, number>();
        rows.forEach((p: any) => aggMap.set(p.status, (aggMap.get(p.status) || 0) + 1));
        const statusAgg = Array.from(aggMap.entries()).map(([status, count]) => ({ status, count }));
        return { rows: sortProjectRows(rowsFiltered), total: rowsFiltered.length, pages: 1, statusAgg };
      }

      const res: any = await projectService.getAll({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch || undefined,
        status: activeStatus !== "all" ? activeStatus : undefined,
        ...dateFilterParams(dateFilter),
        ...ruleFilterParams(ruleFilter),
        sort: tableSort.key || undefined,
        dir: tableSort.key ? tableSort.dir : undefined,
      });
      if (Array.isArray(res)) return { rows: [], total: 0, pages: 1, statusAgg: [] };
      return {
        rows: res?.data ?? [],
        total: res?.total ?? 0,
        pages: res?.pages ?? 1,
        statusAgg: res?.statusAgg ?? [],
      };
    },
  });
  const projects: any[] = projectsResult?.rows ?? [];
  const statusAgg: { status: number; count: number }[] = projectsResult?.statusAgg ?? [];
  const totalProjectsOverall = statusAgg.reduce((sum, s) => sum + s.count, 0);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => projectService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success(tr("Project deleted successfully"));
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to delete project");
    },
  });

  // Export is a one-off action, not the on-screen table — it fetches the
  // full filtered set on demand rather than paginating.
  const loadAllFilteredProjects = async () => {
    const response = await projectService.getAll();
    const rows: any[] = Array.isArray(response) ? response : response?.data || [];
    const q = debouncedSearch.toLowerCase();
    return sortProjectRows(rows.filter((p: any) => {
      const branchName = typeof p.branch === "object" ? (p.branch?.name || "") : (p.branch || "");
      const matchesSearch =
        !q ||
        (p.name || "").toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q) ||
        (p.clientid?.company || "").toLowerCase().includes(q) ||
        (Array.isArray(p.tags) ? p.tags.join(" ") : (p.tags || "")).toLowerCase().includes(q) ||
        branchName.toLowerCase().includes(q);
      const matchesStatus = activeStatus === "all" || p.status === activeStatus;
      return matchesSearch && matchesStatus && inDateFilter(p.start_date, dateFilter);
    }));
  };

  // The table already shows exactly one server-paginated page — no further
  // client-side slicing needed.
  const paginatedProjects = projects;
  const totalProjectPages = projectsResult?.pages ?? 1;
  const safeProjectPage = Math.min(currentPage, totalProjectPages);
  const projectPageSize = itemsPerPage >= 999999 ? (paginatedProjects.length || 1) : itemsPerPage;
  const filteredProjectsCount = projectsResult?.total ?? 0;
  const projectPageIds = paginatedProjects.map((p: any) => p._id);
  const allProjectPageSelected = projectPageIds.length > 0 && projectPageIds.every((id: string) => selectedProjects.includes(id));

  const handleBulkAction = async () => {
    if (selectedProjects.length === 0) {
      toast.error(tr("No projects selected."));
      return;
    }
    if (bulkState.massDelete) {
      setDeleteTarget("bulk");
      return;
    }
    setIsBulkLoading(true);
    try {
      if (bulkState.status) {
        const status = parseInt(bulkState.status);
        await Promise.all(selectedProjects.map(id => projectService.update(id, { status })));
        toast.success(`Updated ${selectedProjects.length} projects.`);
      }
      if (bulkState.assignStaff.length > 0) {
        const res: any = await projectService.bulkAssign(selectedProjects, bulkState.assignStaff, bulkState.replaceMembers);
        const n = bulkState.assignStaff.length;
        const m = res?.updated ?? selectedProjects.length;
        toast.success(`Assigned ${n} staff to ${m} project${m === 1 ? "" : "s"}`);
      }
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setSelectedProjects([]);
      setBulkActionOpen(false);
      setBulkState(emptyBulkState);
    } catch (err: any) {
      toast.error(tr("Failed to perform bulk action."));
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleExport = async (type: "xlsx" | "csv" | "pdf" | "print") => {
    const exportRows = await loadAllFilteredProjects();
    if (exportRows.length === 0) {
      toast.error(tr("No data to export"));
      return;
    }

    if (type === "csv" || type === "xlsx") {
      const headers = ["Project Name", "Customer", "Tags", "Start Date", "Deadline", "Status"];
      const rows = exportRows.map((p: any) => [
        p.name || "",
        p.clientid?.company || "Unknown",
        p.tags ? p.tags.join(", ") : "",
        p.start_date ? formatDate(p.start_date) : "-",
        p.deadline ? formatDate(p.deadline) : "-",
        statusConfig.find(s => s.id === p.status)?.label || "Not Started"
      ]);

      const csvContent = "data:text/csv;charset=utf-8," 
        + [headers.join(","), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
      
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `projects_export_${new Date().toISOString().split('T')[0]}.${type}`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success(`Exported successfully as ${type.toUpperCase()}`);
    } else if (type === "print") {
      window.print();
    } else if (type === "pdf") {
      toast.success(tr("Ready to save - choose Save as PDF in print options"));
      window.print();
    }
  };

  const stats = useMemo(() => {
    return statusConfig.map(status => ({
      ...status,
      count: statusAgg.find(s => s.status === status.id)?.count || 0
    }));
  }, [statusAgg]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{tr("Projects")}</h1>
          {can("Projects", "Create") && (
            <Button onClick={() => navigate("/admin/projects/create")} className="rounded-xl font-black gap-2 shadow-lg shadow-primary/20 px-6 h-11 uppercase text-xs tracking-widest">
              <Plus className="mr-2 h-4 w-4" />
              {tr("New Project")}
            </Button>
          )}
        </div>

        {/* Live Status Filters */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant={activeStatus === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => { setActiveStatus("all"); setCurrentPage(1); }}
            className="h-8 text-xs font-medium"
          >
            {tr("All")}
            <span className="ml-1.5 opacity-60">({totalProjectsOverall})</span>
          </Button>
          {stats.map((status) => (
            <Button
              key={status.id}
              variant={activeStatus === status.id ? "default" : "outline"}
              size="sm"
              onClick={() => { setActiveStatus(status.id); setCurrentPage(1); }}
              className="h-8 text-xs font-medium"
            >
              {status.label}
              <span className="ml-1.5 opacity-60">({status.count})</span>
            </Button>
          ))}
        </div>

        <Card>
          <CardContent className="p-0">
            {/* Control Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 border-b">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={itemsPerPage >= 999999 ? "All" : itemsPerPage.toString()}
                  onValueChange={(val) => { setItemsPerPage(val === "All" ? 999999 : Number(val)); setCurrentPage(1); }}
                >
                  <SelectTrigger className="w-[70px] h-8 text-[11px] font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                    <SelectItem value="All">{tr("All")}</SelectItem>
                  </SelectContent>
                </Select>
 
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 gap-2 text-xs font-bold uppercase tracking-wider hover:bg-transparent">
                      <Download className="h-3.5 w-3.5" />
                      {tr("Export")}
                      <ChevronDown className="h-3 w-3 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-40">
                    <DropdownMenuItem onClick={() => handleExport("xlsx")} className="gap-3 cursor-pointer text-xs font-bold">
                      <FileSpreadsheet className="h-4 w-4 text-green-600" />
                      <span>{tr("Excel")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport("csv")} className="gap-3 cursor-pointer text-xs font-bold">
                      <FileJson className="h-4 w-4 text-blue-600" />
                      <span>{tr("CSV")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport("pdf")} className="gap-3 cursor-pointer text-xs font-bold">
                      <FileType className="h-4 w-4 text-red-600" />
                      <span>{tr("PDF")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport("print")} className="gap-3 cursor-pointer text-xs font-bold">
                      <Printer className="h-4 w-4 text-gray-600" />
                      <span>{tr("Print")}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Dialog open={bulkActionOpen} onOpenChange={(open) => {
                  if (open && selectedProjects.length === 0) {
                    toast.error(tr("Please select at least one project first."));
                    return;
                  }
                  setBulkState(emptyBulkState); // clear unsaved bulk choices on open/close
                  setBulkActionOpen(open);
                }}>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 px-4 rounded-md gap-2 font-black uppercase text-[10px] tracking-widest bg-slate-50 border-slate-200 text-slate-700">
                      {tr("Bulk Actions")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md">
                    <DialogHeader>
                      <DialogTitle>{tr("Bulk Actions")}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-5 pt-4">
                      <div className="flex items-center space-x-2">
                        <Checkbox 
                          id="massDelete" 
                          className="border-red-500 data-[state=checked]:bg-red-500"
                          checked={bulkState.massDelete}
                          onCheckedChange={(checked) => setBulkState({...bulkState, massDelete: checked as boolean})}
                        />
                        <Label htmlFor="massDelete" className="text-red-600 font-bold">{tr("Mass Delete")}</Label>
                      </div>
                      <div className="grid grid-cols-1 gap-5 mt-2 pt-5 border-t">
                        <div className="space-y-2">
                          <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">{tr("Status")}</Label>
                          <Select value={bulkState.status} onValueChange={(val) => setBulkState({...bulkState, status: val})} disabled={bulkState.massDelete}>
                            <SelectTrigger className="h-10"><SelectValue placeholder={tr("Select Status")} /></SelectTrigger>
                            <SelectContent>
                              {statusConfig.map(s => (
                                <SelectItem key={s.id} value={s.id.toString()}>{s.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">{tr("Assign Staff")}</Label>
                          <SearchableSelect
                            multiple
                            options={assignStaffOptions}
                            value={bulkState.assignStaff}
                            onValueChange={(val: string[]) => setBulkState({ ...bulkState, assignStaff: Array.isArray(val) ? val : [] })}
                            placeholder={tr("Select staff to add as members")}
                            disabled={bulkState.massDelete}
                          />
                          <div className="flex items-center space-x-2 pt-1">
                            <Checkbox
                              id="replaceMembers"
                              checked={bulkState.replaceMembers}
                              onCheckedChange={(checked) => setBulkState({ ...bulkState, replaceMembers: checked as boolean })}
                              disabled={bulkState.massDelete}
                            />
                            <Label htmlFor="replaceMembers" className="text-xs">{tr("Replace existing members")}</Label>
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-4 border-t mt-4">
                        <Button variant="outline" onClick={() => setBulkActionOpen(false)}>{tr("Cancel")}</Button>
                        <Button onClick={handleBulkAction} disabled={isBulkLoading}>
                          {isBulkLoading ? "Processing..." : "Confirm"}
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>

              <div className="flex w-full items-center gap-2 sm:w-auto">
                <DateFilter value={dateFilter} onChange={(v) => { setDateFilter(v); setCurrentPage(1); }} field="Start date" className="h-8" />
                <RuleFilter moduleKey="projects" fields={projectFilterFields} value={ruleFilter} onChange={setRuleFilter} />
                <div className="relative flex-1 sm:flex-none">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder={tr("Search projects...")}
                    className="pl-8 h-8 w-full sm:w-[200px] text-xs"
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                  />
                </div>
              </div>
            </div>

            {/* Old Table Style */}
            <div className="overflow-x-auto">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8">
                      <Checkbox
                        checked={allProjectPageSelected}
                        onCheckedChange={() => {
                          setSelectedProjects(prev =>
                            allProjectPageSelected ? prev.filter((id: string) => !projectPageIds.includes(id)) : [...new Set([...prev, ...projectPageIds])]
                          );
                        }}
                      />
                    </TableHead>
                    <TableHead>#</TableHead>
                    <TableHead {...tableSort.headProps("name")}>{tr("Project Name")}</TableHead>
                    <TableHead {...tableSort.headProps("customer")}>{tr("Customer")}</TableHead>
                    {canUseBranch && <TableHead {...tableSort.headProps("branch")}>{tr("Branch")}</TableHead>}
                    <TableHead {...tableSort.headProps("tags")}>{tr("Tags")}</TableHead>
                    <TableHead className="text-center" {...tableSort.headProps("start")}>{tr("Start Date")}</TableHead>
                    <TableHead className="text-center" {...tableSort.headProps("deadline")}>{tr("Deadline")}</TableHead>
                    <TableHead className="text-center">{tr("Members")}</TableHead>
                    <TableHead className="text-center" {...tableSort.headProps("status")}>{tr("Status")}</TableHead>
                    <TableHead className={STICKY_ACTION_HEAD}>{tr("Actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <SkeletonTableRows rows={6} colSpan={10 + (canUseBranch ? 1 : 0)} />
                  ) : paginatedProjects.length === 0 ? (
                    <TableEmpty colSpan={10 + (canUseBranch ? 1 : 0)}>{tr("No projects found.")}</TableEmpty>
                  ) : (
                    paginatedProjects.map((project, index) => (
                      <TableRow key={project._id}>
                        <TableCell>
                          <Checkbox 
                            checked={selectedProjects.includes(project._id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedProjects([...selectedProjects, project._id]);
                              } else {
                                setSelectedProjects(selectedProjects.filter(id => id !== project._id));
                              }
                            }}
                          />
                        </TableCell>
                        <TableCell className="text-muted-foreground">{index + 1}</TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span
                              onClick={() => navigate(`/admin/projects/view/${project._id}`)}
                              className="text-sm font-semibold text-primary hover:underline cursor-pointer"
                            >
                              {project.name}
                            </span>
                            <span className="text-[10px] text-muted-foreground line-clamp-1">{htmlToPlainText(project.description)}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span 
                            onClick={() => navigate(`/admin/customers/${project.clientid?._id}`)}
                            className="text-xs font-medium text-zinc-700 hover:text-primary cursor-pointer transition-colors"
                          >
                            {project.clientid?.company || "Unknown"}
                          </span>
                        </TableCell>
                        {canUseBranch && (
                          <TableCell className="whitespace-nowrap">
                            {typeof project.branch === "object" ? (project.branch?.name || "-") : (project.branch || "-")}
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {project.tags && project.tags.length > 0 ? (
                              project.tags.map((tag: string) => (
                                <Badge key={tag} variant="secondary" className="text-[9px] px-1 h-4 font-bold uppercase">
                                  {tag.trim()}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-[10px] text-zinc-300">{tr("No tags")}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          {project.start_date ? formatDate(project.start_date) : "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          {project.deadline ? formatDate(project.deadline) : "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <MemberAvatars members={project.team} />
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge className={`rounded-md px-1.5 py-0.5 font-bold text-[9px] uppercase tracking-tighter ${statusConfig.find(s => s.id === project.status)?.color || statusConfig[0].color}`}>
                            {statusConfig.find(s => s.id === project.status)?.label || "Not Started"}
                          </Badge>
                        </TableCell>
                        <TableCell className={STICKY_ACTION_CELL}>
                          <TableActions
                            onView={() => navigate(`/admin/projects/view/${project._id}`)}
                            onEdit={() => navigate(`/admin/projects/edit/${project._id}`)}
                            onDeleteRequest={() => setDeleteTarget({ id: project._id, name: project.name || "" })}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Footer */}
            <TablePagination
              page={safeProjectPage}
              pageSize={projectPageSize}
              total={filteredProjectsCount}
              onPageChange={(p) => setCurrentPage(Math.min(Math.max(1, p), totalProjectPages))}
            />
          </CardContent>
        </Card>
      </div>
      <TwoStepDeleteDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
        title={deleteTarget === "bulk" ? "Delete these projects?" : "Delete this project?"}
        itemLabel={
          deleteTarget === "bulk"
            ? `${selectedProjects.length} ${selectedProjects.length === 1 ? tr("project") : tr("projects")}`
            : deleteTarget?.name
        }
        onConfirm={async () => {
          if (deleteTarget === "bulk") {
            try {
              await projectService.bulkDelete(selectedProjects);
            } catch (err: any) {
              toast.error(err?.message || tr("Failed to perform bulk action."));
              throw err;
            }
            toast.success(`Deleted ${selectedProjects.length} projects.`);
            queryClient.invalidateQueries({ queryKey: ["projects"] });
            setSelectedProjects([]);
            setBulkActionOpen(false);
            setBulkState(emptyBulkState);
          } else if (deleteTarget) {
            await deleteMutation.mutateAsync(deleteTarget.id);
          }
        }}
      />
    </DashboardLayout>
  );
};

export default Projects;
