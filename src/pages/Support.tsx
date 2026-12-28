import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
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
  Plus, Search, ChevronDown, Download, FileSpreadsheet, FileJson, FileType, Printer, MoreHorizontal 
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supportService } from "@/api/services/support.service";
import { formatDate } from "@/lib/dateFormat";
import { TableActions } from "@/components/TableActions";
import { useToast } from "@/hooks/use-toast";
import { SkeletonTableRows } from "@/components/ui/skeleton-table-rows";
import { usePermissions } from "@/hooks/usePermissions";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { TagInput, splitTags, joinTags } from "@/components/shared/TagInput";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty, TablePagination, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/components/ui/table";
import { defaultPageSize } from "@/lib/tablePageSize";
import { useTableSort, sortRows } from "@/lib/tableSort";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";

// Page size meaning "All" (every row).
const ALL_ROWS = Number.MAX_SAFE_INTEGER;

const TICKET_SORT_KEYS = new Set(["subject", "tags", "department", "service", "contact", "status", "priority", "last_reply", "created"]);
const nameOf = (v: any) => (v && typeof v === "object" ? v.name : v);

/** What each ticket column shows, used by the header arrows. */
export const ticketSortValue = (t: any, key: string): unknown => {
  switch (key) {
    case "subject": return t.subject;
    case "tags": return Array.isArray(t.tags) ? t.tags[0] : t.tags;
    case "department": return nameOf(t.department);
    case "service": return t.service;
    case "contact": return t.contact_name || t.name;
    case "status": return nameOf(t.status) || "Open";
    case "priority": return nameOf(t.priority) || "Medium";
    case "last_reply": return t.last_reply;
    case "created": return t.createdAt;
    default: return null;
  }
};

const Support = () => {
  const [search, setSearch] = useState("");
  const [itemsPerPage, setItemsPerPage] = useState(() => defaultPageSize(25));
  const [currentPage, setCurrentPage] = useState(1);
  const { toast } = useToast();
  const { can, user } = usePermissions();
  const navigate = useNavigate();
  // "Filter" button rules: every ticket is loaded, so they run here in the browser.
  const [ruleFilter, setRuleFilterRaw] = useRuleFilter("tickets");
  const setRuleFilter = (v: any) => { setRuleFilterRaw(v); setCurrentPage(1); };
  const queryClient = useQueryClient();
  const tableSort = useTableSort((k) => TICKET_SORT_KEYS.has(k));
  useEffect(() => {
    setCurrentPage(1);
  }, [tableSort.key, tableSort.dir]);

  const [selectedTickets, setSelectedTickets] = useState<string[]>([]);
  const [bulkActionOpen, setBulkActionOpen] = useState(false);
  const [bulkState, setBulkState] = useState({
    massDelete: false,
    status: "",
    department: "",
    priority: "",
    tags: "",
    service: ""
  });
  const [isBulkLoading, setIsBulkLoading] = useState(false);

  const { data: tickets = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ["tickets"],
    queryFn: supportService.getTickets,
  });

  const deleteMutation = useMutation({
    mutationFn: supportService.deleteTicket,
    onSuccess: () => {
      toast({ title: tr("Success"), description: tr("Ticket deleted successfully") });
      refetch();
    },
    onError: (error: any) => {
      toast({ 
        title: tr("Error"), 
        description: error.response?.data?.message || "Failed to delete ticket", 
        variant: "destructive" 
      });
    }
  });

  const handleBulkAction = async () => {
    if (selectedTickets.length === 0) {
      toast({ title: tr("Error"), description: tr("No tickets selected.")});
      return;
    }
    setIsBulkLoading(true);
    try {
      if (bulkState.massDelete) {
        await supportService.bulkDeleteTickets(selectedTickets);
        toast({ title: tr("Success"), description: `Deleted ${selectedTickets.length} tickets.` });
      } else {
        const updates: any = {};
        if (bulkState.status) updates.status = bulkState.status;
        if (bulkState.department) updates.department = bulkState.department;
        if (bulkState.priority) updates.priority = bulkState.priority;
        if (bulkState.service) updates.service = bulkState.service;
        if (bulkState.tags) updates.tags = bulkState.tags.split(",").map(s => s.trim());

        if (Object.keys(updates).length > 0) {
          await Promise.all(selectedTickets.map(id => supportService.updateTicket(id, updates)));
          toast({ title: tr("Success"), description: `Updated ${selectedTickets.length} tickets.` });
        }
      }
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      setSelectedTickets([]);
      setBulkActionOpen(false);
      setBulkState({ massDelete: false, status: "", department: "", priority: "", tags: "", service: "" });
    } catch (err: any) {
      toast({ title: tr("Error"), description: tr("Failed to perform bulk action.")});
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedTickets(paginated.map((t: any) => t._id));
    } else {
      setSelectedTickets([]);
    }
  };

  // Fields of the "Filter" button. Choices come from the loaded tickets.
  const ticketFilterFields: FilterField[] = useMemo(() => {
    const rows = Array.isArray(tickets) ? tickets : [];
    const refOpts = (key: string, labelOf: (x: any) => string) => {
      const seen = new Map<string, string>();
      rows.forEach((t: any) => {
        const r = t?.[key];
        if (r && typeof r === "object" && r._id && !seen.has(String(r._id))) seen.set(String(r._id), labelOf(r) || String(r._id));
      });
      return Array.from(seen, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
    };
    const statusLabel = (s: string) => (s === "progress" ? "In Progress" : s.charAt(0).toUpperCase() + s.slice(1));
    const statusOpts = Array.from(new Set(rows.map((t: any) => String(nameOf(t.status) || "open")))).sort().map((s) => ({ value: s, label: statusLabel(s) }));
    const isClosed = (t: any) => /clos/i.test(String(nameOf(t.status) || ""));
    const myId = user?._id ? String(user._id) : "";
    return [
      { key: "subject", label: "Subject", type: "text" },
      { key: "message", label: "Message", type: "text" },
      { key: "contact", label: "Contact", type: "text", get: (t: any) => t.contact_name || t.name || "" },
      { key: "client", label: "Customer", type: "select", options: refOpts("client", (c) => c.company) },
      { key: "department", label: "Department", type: "select", options: refOpts("department", (d) => d.name) },
      { key: "status", label: "Status", type: "select", options: statusOpts, get: (t: any) => String(nameOf(t.status) || "open") },
      { key: "priority", label: "Priority", type: "select", options: refOpts("priority", (p) => p.name) },
      { key: "service", label: "Service", type: "text" },
      { key: "assigned", label: "Assigned To", type: "select", options: refOpts("assigned", (s) => [s.firstname, s.lastname].filter(Boolean).join(" ")) },
      { key: "tags", label: "Tags", type: "text" },
      { key: "last_reply", label: "Last Reply", type: "date", get: (t: any) => t.lastreply || t.last_reply },
      { key: "createdAt", label: "Created Date", type: "date" },
      { key: "assigned_to_me", label: "Assigned to me", type: "preset", test: (t: any) => !!myId && String(t.assigned?._id ?? t.assigned ?? "") === myId },
      { key: "open_tickets", label: "Open tickets (not closed)", type: "preset", test: (t: any) => !isClosed(t) },
      { key: "unanswered", label: "No reply yet", type: "preset", test: (t: any) => !(t.lastreply || t.last_reply) },
      { key: "unassigned", label: "Not assigned", type: "preset", test: (t: any) => !t.assigned },
    ];
  }, [tickets, user?._id]);

  const filtered = applyRuleFilter(tickets, ruleFilter, ticketFilterFields).filter((t: any) => {
    const q = search.toLowerCase();
    const departmentName = (typeof t.department === "object" ? t.department?.name : t.department) || "";
    const statusName = (typeof t.status === "object" ? t.status?.name : t.status) || "";
    const priorityName = (typeof t.priority === "object" ? t.priority?.name : t.priority) || "";
    const contactName = t.contact_name || t.name || "";
    const tagsMatch = Array.isArray(t.tags) && t.tags.some((tag: any) => (tag || "").toLowerCase().includes(q));
    return (
      (t.subject || "").toLowerCase().includes(q) ||
      (t.client?.company || "").toLowerCase().includes(q) ||
      tagsMatch ||
      departmentName.toLowerCase().includes(q) ||
      (t.service || "").toLowerCase().includes(q) ||
      contactName.toLowerCase().includes(q) ||
      statusName.toLowerCase().includes(q) ||
      priorityName.toLowerCase().includes(q)
    );
  });

  // Table header arrows (?sort=&dir=): every ticket is loaded, so the list is sorted here.
  const sorted = tableSort.key ? sortRows(filtered, (t: any) => ticketSortValue(t, tableSort.key as string), tableSort.dir) : filtered;

  const handleExport = (type: "xlsx" | "csv" | "pdf" | "print" | "json") => {
    if (filtered.length === 0) {
      toast({ title: tr("Error"), description: tr("No data to export"), variant: "destructive" });
      return;
    }

    if (type === "csv" || type === "xlsx") {
      const headers = ["Subject", "Tags", "Department", "Service", "Contact", "Status", "Priority", "Last Reply", "Created"];
      const rows = sorted.map((t: any) => [
        t.subject || "",
        t.tags ? t.tags.join(", ") : "",
        typeof t.department === 'object' ? t.department?.name : t.department || "-",
        t.service || "-",
        t.contact_name || t.name || "-",
        typeof t.status === 'object' ? t.status?.name : t.status || "Open",
        typeof t.priority === 'object' ? t.priority?.name : t.priority || "Medium",
        t.last_reply ? formatDate(t.last_reply) : "No reply yet",
        t.createdAt ? formatDate(t.createdAt) : "-"
      ]);

      const csvContent = "data:text/csv;charset=utf-8," 
        + [headers.join(","), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))].join("\n");
      
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `tickets_export_${new Date().toISOString().split('T')[0]}.${type}`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast({ title: tr("Success"), description: `Exported successfully as ${type.toUpperCase()}` });
    } else if (type === "json") {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(sorted, null, 2));
      const link = document.createElement("a");
      link.setAttribute("href", dataStr);
      link.setAttribute("download", `tickets_export_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast({ title: tr("Success"), description: tr("Exported successfully as JSON") });
    } else if (type === "print") {
      window.print();
    } else if (type === "pdf") {
      toast({ title: tr("Print Mode"), description: tr("Ready to save - choose Save as PDF in print options") });
      window.print();
    }
  };

  const totalItems = filtered.length;
  // "All" = every ticket (no 1000 cap). The page is kept inside the range so a
  // bigger page size or a narrower filter never shows an empty table.
  const pageSize = itemsPerPage >= ALL_ROWS ? Math.max(totalItems, 1) : itemsPerPage;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const paginated = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{tr("Support Tickets")}</h1>
          {can("Support", "Create") && (
            <Button onClick={() => navigate("/admin/support/create")} className="rounded-xl font-black gap-2 shadow-lg shadow-primary/20 px-6 h-11 uppercase text-xs tracking-widest">
              <Plus className="h-4 w-4" />
              {tr("New Ticket")}
            </Button>
          )}
        </div>

        <Card className="overflow-hidden">
          <CardContent className="p-0">
            {/* Table Header Controls */}
            <div className="p-4 border-b flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50">
              <div className="flex items-center gap-4">
                <Select value={itemsPerPage >= ALL_ROWS ? "all" : itemsPerPage.toString()} onValueChange={(v) => { setItemsPerPage(v === "all" ? ALL_ROWS : parseInt(v)); setCurrentPage(1); }}>
                  <SelectTrigger className="w-[70px] h-9 bg-white border-slate-200 rounded-lg text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="25">25</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                    <SelectItem value="all">{tr("All")}</SelectItem>
                  </SelectContent>
                </Select>
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="h-9 text-xs font-bold bg-white border-slate-200 rounded-lg uppercase tracking-wider">
                      {tr("Export")} <ChevronDown className="ml-2 h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-40">
                    <DropdownMenuItem onClick={() => handleExport("xlsx")} className="text-xs font-medium cursor-pointer"><FileSpreadsheet className="mr-2 h-3.5 w-3.5 text-green-600" /> {tr("Excel")}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport("pdf")} className="text-xs font-medium cursor-pointer"><FileType className="mr-2 h-3.5 w-3.5 text-red-600" /> {tr("PDF")}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport("json")} className="text-xs font-medium cursor-pointer"><FileJson className="mr-2 h-3.5 w-3.5 text-blue-600" /> {tr("JSON")}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport("print")} className="text-xs font-medium cursor-pointer"><Printer className="mr-2 h-3.5 w-3.5 text-slate-600" /> {tr("Print")}</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Dialog open={bulkActionOpen} onOpenChange={(open) => {
                  if (open && selectedTickets.length === 0) {
                    toast({ title: tr("Error"), description: tr("Please select at least one ticket first.")});
                    return;
                  }
                  setBulkState({ massDelete: false, status: "", department: "", priority: "", tags: "", service: "" }); // clear unsaved bulk choices on open/close
                  setBulkActionOpen(open);
                }}>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="h-11 px-6 rounded-xl font-black gap-2 uppercase tracking-widest text-[10px] bg-slate-50 border-slate-200 text-slate-700">
                      {tr("Bulk Actions")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md bg-white">
                    <DialogHeader>
                      <DialogTitle className="text-lg font-bold">{tr("Bulk Actions")}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="flex items-center space-x-2">
                        <Checkbox id="merge" disabled />
                        <Label htmlFor="merge" className="text-sm font-semibold text-slate-400">{tr("Merge Tickets (Not Supported)")}</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox 
                          id="mass_delete" 
                          className="border-red-200 data-[state=checked]:bg-red-500 data-[state=checked]:border-red-500" 
                          checked={bulkState.massDelete}
                          onCheckedChange={(checked) => setBulkState({...bulkState, massDelete: checked as boolean})}
                        />
                        <Label htmlFor="mass_delete" className="text-sm font-semibold text-red-600">{tr("Mass Delete")}</Label>
                      </div>
                      
                      <div className="grid gap-4 pt-2">
                        <div className="space-y-1.5">
                          <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{tr("Change Status")}</Label>
                          <Select value={bulkState.status} onValueChange={(val) => setBulkState({...bulkState, status: val})} disabled={bulkState.massDelete}>
                            <SelectTrigger className="h-10 bg-slate-50/50 border-slate-200 rounded-lg">
                              <SelectValue placeholder={tr("Select Status")} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open">{tr("Open")}</SelectItem>
                              <SelectItem value="progress">{tr("In Progress")}</SelectItem>
                              <SelectItem value="closed">{tr("Closed")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{tr("Department")}</Label>
                          <Select value={bulkState.department} onValueChange={(val) => setBulkState({...bulkState, department: val})} disabled={bulkState.massDelete}>
                            <SelectTrigger className="h-10 bg-slate-50/50 border-slate-200 rounded-lg">
                              <SelectValue placeholder={tr("Select Department")} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="support">{tr("Support")}</SelectItem>
                              <SelectItem value="sales">{tr("Sales")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{tr("Ticket Priority")}</Label>
                          <Select value={bulkState.priority} onValueChange={(val) => setBulkState({...bulkState, priority: val})} disabled={bulkState.massDelete}>
                            <SelectTrigger className="h-10 bg-slate-50/50 border-slate-200 rounded-lg">
                              <SelectValue placeholder={tr("Select Priority")} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="low">{tr("Low")}</SelectItem>
                              <SelectItem value="medium">{tr("Medium")}</SelectItem>
                              <SelectItem value="high">{tr("High")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <TagInput
                            value={splitTags(bulkState.tags)}
                            onChange={(tags) => setBulkState({ ...bulkState, tags: joinTags(tags) })}
                            disabled={bulkState.massDelete}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{tr("Service")}</Label>
                          <Select value={bulkState.service} onValueChange={(val) => setBulkState({...bulkState, service: val})} disabled={bulkState.massDelete}>
                            <SelectTrigger className="h-10 bg-slate-50/50 border-slate-200 rounded-lg">
                              <SelectValue placeholder={tr("Search Service...")} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="s1">{tr("Support")}</SelectItem>
                              <SelectItem value="s2">{tr("Billing")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                      <DialogClose asChild>
                        <Button variant="ghost" className="font-bold uppercase tracking-widest text-[10px]">{tr("Close")}</Button>
                      </DialogClose>
                      <Button 
                        className="font-bold uppercase tracking-widest text-[10px]"
                        onClick={handleBulkAction}
                        disabled={isBulkLoading}
                      >
                        {isBulkLoading ? "Processing..." : "Confirm"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto">
                <RuleFilter moduleKey="tickets" fields={ticketFilterFields} value={ruleFilter} onChange={setRuleFilter} />
                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder={tr("Search...")}
                    className="pl-9 h-9 bg-white border-slate-200 rounded-lg text-xs"
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table className="min-w-[1200px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox 
                        className="border-slate-300"
                        checked={paginated.length > 0 && selectedTickets.length === paginated.length}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead className="min-w-[200px]" {...tableSort.headProps("subject")}>{tr("Subject")}</TableHead>
                    <TableHead {...tableSort.headProps("tags")}>{tr("Tags")}</TableHead>
                    <TableHead {...tableSort.headProps("department")}>{tr("Department")}</TableHead>
                    <TableHead {...tableSort.headProps("service")}>{tr("Service")}</TableHead>
                    <TableHead {...tableSort.headProps("contact")}>{tr("Contact")}</TableHead>
                    <TableHead {...tableSort.headProps("status")}>{tr("Status")}</TableHead>
                    <TableHead {...tableSort.headProps("priority")}>{tr("Priority")}</TableHead>
                    <TableHead {...tableSort.headProps("last_reply")}>{tr("Last Reply")}</TableHead>
                    <TableHead {...tableSort.headProps("created")}>{tr("Created")}</TableHead>
                    <TableHead className={STICKY_ACTION_HEAD}>{tr("Options")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <SkeletonTableRows rows={6} colSpan={12} />
                  ) : paginated.length === 0 ? (
                    <TableEmpty colSpan={12}>{tr("No tickets found")}</TableEmpty>
                  ) : (
                    paginated.map((ticket, index) => (
                      <TableRow key={ticket._id} className="group">
                        <TableCell>
                          <Checkbox 
                            className="border-slate-300 data-[state=checked]:bg-primary"
                            checked={selectedTickets.includes(ticket._id)}
                            onCheckedChange={(checked) => {
                              if (checked) setSelectedTickets([...selectedTickets, ticket._id]);
                              else setSelectedTickets(selectedTickets.filter(id => id !== ticket._id));
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          {(safePage - 1) * pageSize + index + 1}
                        </TableCell>
                        <TableCell>
                          <span className="font-semibold text-primary hover:underline cursor-pointer">
                            {ticket.subject}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {ticket.tags && ticket.tags.length > 0 ? (
                              ticket.tags.map((tag: string) => (
                                <Badge key={tag} variant="secondary" className="text-[9px] px-1.5 h-5 font-bold uppercase bg-slate-100 text-slate-600">
                                  {tag}
                                </Badge>
                              ))
                            ) : "-"}
                          </div>
                        </TableCell>
                        <TableCell>
                          {typeof ticket.department === 'object' ? ticket.department?.name : ticket.department || "-"}
                        </TableCell>
                        <TableCell>{ticket.service || "-"}</TableCell>
                        <TableCell>{ticket.contact_name || ticket.name || "-"}</TableCell>
                        <TableCell>
                          <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] uppercase font-bold tracking-wider">
                            {typeof ticket.status === 'object' ? ticket.status?.name : ticket.status || "Open"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className="bg-yellow-50 text-yellow-700 border-yellow-200 text-[10px] uppercase font-bold tracking-wider">
                            {typeof ticket.priority === 'object' ? ticket.priority?.name : ticket.priority || "Medium"}
                          </Badge>
                        </TableCell>
                        <TableCell>{ticket.last_reply ? formatDate(ticket.last_reply) : "No reply yet"}</TableCell>
                        <TableCell>{formatDate(ticket.createdAt)}</TableCell>
                        <TableCell className={STICKY_ACTION_CELL}>
                          <TableActions 
                            onView={() => navigate(`/admin/support/view/${ticket._id}`)}
                            onEdit={() => navigate(`/admin/support/edit/${ticket._id}`)}
                            onDelete={() => {
                              console.log("Delete triggered for ticket:", ticket._id);
                              deleteMutation.mutate(ticket._id);
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            {!isLoading && filtered.length > 0 && (
              <TablePagination
                page={safePage}
                pageSize={pageSize}
                total={totalItems}
                onPageChange={(p) => setCurrentPage(Math.min(Math.max(1, p), totalPages))}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Support;
