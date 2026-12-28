import { useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableEmpty,
  TablePagination,
  STICKY_ACTION_HEAD,
  STICKY_ACTION_CELL,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  Search,
  Mail,
  Loader2,
  X,
  Eye,
  Inbox,
  Clock,
  Send,
  AlertTriangle
} from "lucide-react";
import { ExportButton } from "@/components/ui/export-button";
import { useQuery } from "@tanstack/react-query";
import { utilityService } from "@/api/services/utility.service";
import { format } from "date-fns";
import { toast } from "sonner";
import { Linkify } from "@/components/chat/LinkifiedText";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";

/** "Filter" button fields (checked in the browser on the loaded logs). */
const PIPE_FILTER_FIELDS: FilterField[] = [
  { key: "from_name", label: "From Name", type: "text" },
  { key: "date", label: "Date", type: "date" },
  { key: "to", label: "To", type: "text" },
  { key: "from_email", label: "From Email", type: "text" },
  { key: "subject", label: "Subject", type: "text" },
  { key: "message", label: "Message", type: "text" },
  {
    key: "status", label: "Status", type: "select",
    options: [{ value: "success", label: "Success" }, { value: "spam", label: "Spam" }, { value: "blocked", label: "Blocked" }],
    get: (l) => String(l.status || "").toLowerCase(),
  },
  { key: "p_success", label: "Imported (success)", type: "preset", test: (l) => String(l.status || "").toLowerCase() === "success" },
  { key: "p_problem", label: "Spam or blocked", type: "preset", test: (l) => ["spam", "blocked"].includes(String(l.status || "").toLowerCase()) },
  { key: "p_last7", label: "Last 7 days", type: "preset", test: (l) => !!l.date && Date.now() - new Date(l.date).getTime() <= 7 * 86400000 },
];

const TicketPipeLog = () => {
  const [pageSize, setPageSize] = useState("10");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<any>(null);
  const [ruleFilter, setRuleFilter] = useRuleFilter("ticket-pipe-log");

  const formatLogDate = (dateStr: any) => {
    if (!dateStr) return "-";
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return "-";
      return format(date, "yyyy-MM-dd HH:mm:ss");
    } catch {
      return "-";
    }
  };

  // Fetch Ticket Pipe Logs from Backend
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["ticketPipeLogs"],
    queryFn: utilityService.getTicketPipeLogs,
  });

  // Filter logs by search term and date
  const filteredData = applyRuleFilter(logs as any[], ruleFilter, PIPE_FILTER_FIELDS).filter((log: any) => {
    const search = searchTerm.toLowerCase();
    const matchesSearch = 
      log.from_name?.toLowerCase().includes(search) ||
      log.from_email?.toLowerCase().includes(search) ||
      log.to?.toLowerCase().includes(search) ||
      log.subject?.toLowerCase().includes(search) ||
      log.message?.toLowerCase().includes(search) ||
      log.status?.toLowerCase().includes(search);

    // Date filter (Timezone-Safe Exact Day Matching)
    let matchesDate = true;
    if (filterDate) {
      if (!log.date) return false;
      const logDate = new Date(log.date);
      if (isNaN(logDate.getTime())) return false;
      const [year, month, day] = filterDate.split("-").map(Number);
      
      matchesDate = 
        logDate.getFullYear() === year &&
        logDate.getMonth() === (month - 1) &&
        logDate.getDate() === day;
    }

    return matchesSearch && matchesDate;
  });


  // Pagination calculation
  const totalEntries = filteredData.length;
  const sizeVal = pageSize === "All" ? totalEntries : parseInt(pageSize);
  const totalPages = Math.ceil(totalEntries / (sizeVal || 1));
  
  // Adjust current page if filters shrink total items
  const activePage = Math.min(currentPage, totalPages || 1);
  
  const startIndex = totalEntries === 0 ? 0 : (activePage - 1) * sizeVal + 1;
  const endIndex = Math.min(activePage * sizeVal, totalEntries);

  const displayData = pageSize === "All" 
    ? filteredData 
    : filteredData.slice((activePage - 1) * sizeVal, activePage * sizeVal);


  const clearDate = () => {
    setFilterDate("");
    setCurrentPage(1);
    toast.success(tr("Date filter cleared"));
  };

  // Helper to get status badges
  const getStatusBadge = (status: string) => {
    const s = status?.toLowerCase();
    if (s === "success") {
      return <Badge className="bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 rounded-full font-bold text-xs uppercase px-2.5 py-0.5 shadow-none hover:bg-emerald-500/20">{tr("Success")}</Badge>;
    }
    if (s === "spam") {
      return <Badge className="bg-amber-500/10 text-amber-600 border border-amber-500/20 rounded-full font-bold text-xs uppercase px-2.5 py-0.5 shadow-none hover:bg-amber-500/20">{tr("Spam")}</Badge>;
    }
    if (s === "blocked") {
      return <Badge className="bg-red-500/10 text-red-600 border border-red-500/20 rounded-full font-bold text-xs uppercase px-2.5 py-0.5 shadow-none hover:bg-red-500/20">{tr("Blocked")}</Badge>;
    }
    return <Badge className="bg-gray-500/10 text-gray-600 border border-gray-500/20 rounded-full font-bold text-xs uppercase px-2.5 py-0.5 shadow-none hover:bg-gray-500/20">{status || "Unknown"}</Badge>;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        
        {/* Header Title Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{tr("Ticket Pipe Log")}</h1>
            <p className="text-muted-foreground text-sm font-medium">{tr("Log of emails imported into support tickets")}</p>
          </div>
        </div>

        {/* Filters Card */}
        <Card className="overflow-hidden">
          <CardHeader className="bg-accent/5 border-b border-border/40 p-5 space-y-4">
            
            {/* Filter by Date controls */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap">{tr("Filter by date:")}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground opacity-60" />
                  <Input 
                    type="date" 
                    className="h-9 rounded-lg border-border/45 bg-background pl-9 text-xs focus-visible:ring-primary/20 animate-in fade-in"
                    value={filterDate}
                    onChange={(e) => {
                      setFilterDate(e.target.value);
                      setCurrentPage(1);
                    }}
                  />
                </div>

                {filterDate && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={clearDate}
                    className="h-9 gap-1 text-xs text-destructive hover:bg-destructive/10 rounded-lg"
                  >
                    <X className="h-3.5 w-3.5" />
                    {tr("Clear")}
                  </Button>
                )}
              </div>
            </div>

            {/* Pagination Size, Search, and Export controls */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1 border-t border-border/20">
              <div className="flex items-center gap-3">
                
                {/* Page Size Dropdown */}
                <Select value={pageSize} onValueChange={(val) => {
                  setPageSize(val);
                  setCurrentPage(1);
                }}>
                  <SelectTrigger className="w-[80px] h-9 rounded-lg border-border/45 bg-background text-xs font-semibold focus:ring-primary/20">
                    <SelectValue placeholder="10" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-border/50 shadow-md">
                    <SelectItem value="10" className="text-xs font-medium">10</SelectItem>
                    <SelectItem value="25" className="text-xs font-medium">25</SelectItem>
                    <SelectItem value="50" className="text-xs font-medium">50</SelectItem>
                    <SelectItem value="100" className="text-xs font-medium">100</SelectItem>
                    <SelectItem value="All" className="text-xs font-medium">{tr("All")}</SelectItem>
                  </SelectContent>
                </Select>

                <RuleFilter moduleKey="ticket-pipe-log" fields={PIPE_FILTER_FIELDS} value={ruleFilter} onChange={(v) => { setRuleFilter(v); setCurrentPage(1); }} />

                <ExportButton
                  data={filteredData}
                  filename="ticket_pipe_logs"
                  columns={[
                    { header: "From Name", key: "from_name" },
                    { header: "Date", key: (log) => formatLogDate(log.date) },
                    { header: "To", key: "to" },
                    { header: "From Email", key: "from_email" },
                    { header: "Subject", key: "subject" },
                    { header: "Message", key: "message" },
                    { header: "Status", key: "status" },
                  ]}
                />
              </div>

              {/* Live Search Input */}
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground opacity-60" />
                <Input 
                  type="text" 
                  placeholder={tr("Search...")} 
                  className="h-9 rounded-lg border-border/45 bg-background pl-9 text-xs focus-visible:ring-primary/20 w-full"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>
          </CardHeader>

          {/* Table Content */}
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr("From Name")}</TableHead>
                    <TableHead>{tr("Date")}</TableHead>
                    <TableHead>{tr("To")}</TableHead>
                    <TableHead>{tr("From Email")}</TableHead>
                    <TableHead>{tr("Subject")}</TableHead>
                    <TableHead>{tr("Message")}</TableHead>
                    <TableHead>{tr("Status")}</TableHead>
                    <TableHead className={STICKY_ACTION_HEAD}>{tr("Action")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <TableRow key={i} className="animate-pulse">
                        <TableCell colSpan={8}>
                          <div className="h-4 bg-muted rounded w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : displayData.length > 0 ? (
                    displayData.map((log: any) => (
                      <TableRow key={log._id} className="group">
                        <TableCell className="whitespace-nowrap">
                          {log.from_name}
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">
                          {formatLogDate(log.date)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {log.to}
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">
                          {log.from_email}
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate">
                          {log.subject}
                        </TableCell>
                        <TableCell className="text-muted-foreground max-w-[220px] truncate">
                          {log.message}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {getStatusBadge(log.status)}
                        </TableCell>
                        <TableCell className={STICKY_ACTION_CELL}>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            onClick={() => setSelectedLog(log)}
                            className="h-8 w-8 text-primary hover:bg-primary/10 rounded-lg transition-colors"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableEmpty colSpan={8}>{tr("No ticket pipe logs found")}</TableEmpty>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Footer */}
            {!isLoading && (
              <TablePagination
                page={activePage}
                pageSize={sizeVal || 1}
                total={totalEntries}
                onPageChange={setCurrentPage}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Ticket Pipe Log Details Modal */}
      <Dialog open={!!selectedLog} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="max-w-2xl rounded-2xl border-border/50 shadow-2xl p-6 bg-background">
          <DialogHeader className="border-b border-border/20 pb-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <Mail className="h-5 w-5 text-primary" />
                {tr("Email Import Details")}
              </DialogTitle>
              <div>
                {selectedLog && getStatusBadge(selectedLog.status)}
              </div>
            </div>
            <DialogDescription className="text-xs font-medium text-muted-foreground mt-1">
              {tr("Complete metadata and contents of the imported email pipeline event.")}
            </DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="space-y-5 pt-4 text-sm animate-fade-in">
              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-accent/5 p-4 rounded-xl border border-border/30">
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground block">{tr("Sender Details")}</span>
                  <p className="font-bold text-gray-800">{selectedLog.from_name}</p>
                  <p className="text-xs text-muted-foreground font-semibold flex items-center gap-1.5 mt-0.5">
                    <Send className="h-3 w-3" />
                    {selectedLog.from_email}
                  </p>
                </div>
                
                <div className="space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground block">{tr("Recipient Details")}</span>
                  <p className="font-bold text-gray-800">{selectedLog.to}</p>
                  <p className="text-xs text-muted-foreground font-semibold flex items-center gap-1.5 mt-0.5">
                    <Clock className="h-3 w-3" />
                    {formatLogDate(selectedLog.date)}
                  </p>
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">{tr("Subject")}</span>
                <p className="font-extrabold text-gray-900 border-l-2 border-primary pl-2.5 py-0.5 text-base">
                  {selectedLog.subject}
                </p>
              </div>

              {/* Message Body */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">{tr("Message Body")}</span>
                <div className="p-4 bg-muted/20 border border-border/40 rounded-xl max-h-64 overflow-y-auto text-sm text-gray-700 font-medium leading-relaxed whitespace-pre-wrap">
                  <Linkify text={selectedLog.message} />
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default TicketPipeLog;
