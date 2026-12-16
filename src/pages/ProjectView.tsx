import { useMemo, useState } from "react";
import { CredentialsPanel } from "@/components/credentials/CredentialsPanel";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ChevronLeft,
  ChevronDown,
  Plus,
  Receipt,
  Pin,
  PinOff,
  Pencil,
  Copy,
  PlayCircle,
  PauseCircle,
  XCircle,
  CheckCircle2,
  Download,
  Eye,
  Trash2,
  Clock,
  Wallet,
  Flag,
  FileText,
  MessageSquare,
  BarChart2,
  Ticket,
  FileSignature,
  DollarSign,
  StickyNote,
  Activity,
  Upload,
  X,
} from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { projectService } from "@/api/services/project.service";
import { staffService } from "@/api/services/staff.service";
import { salesService } from "@/api/services/sales.service";
import { timeEntryService } from "@/api/services/time_entry.service";
import { taskService } from "@/api/services/task.service";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import {
  ProjectTasksTab,
  ProjectTimesheetsTab,
  ProjectMilestonesTab,
  ProjectFilesTab,
  ProjectDiscussionsTab,
  ProjectGanttTab,
  ProjectTicketsTab,
  ProjectContractsTab,
  ProjectSalesTab,
  ProjectNotesTab,
  ProjectActivityTab,
} from "@/components/projects/ProjectTabs";
import { formatDate } from "@/lib/dateFormat";
import { cn } from "@/lib/utils";
import { htmlToPlainText } from "@/lib/richText";
import { RichTextContent } from "@/components/shared/RichTextContent";
import { RichTextEditor } from "@/components/shared/RichTextEditor";
import { useCurrency } from "@/context/CurrencyContext";
import { TableContainer, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty } from "@/components/ui/table";
import { formatHours } from "@/lib/duration";
import { tr } from "@/lib/i18nText";

const statusConfig = [
  { id: 1, label: "Not Started", color: "bg-slate-100 text-slate-700 border-slate-200" },
  { id: 2, label: "In Progress", color: "bg-primary/10 text-primary border-primary/20" },
  { id: 3, label: "On Hold", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  { id: 5, label: "Cancelled", color: "bg-red-50 text-red-700 border-red-200" },
  { id: 4, label: "Finished", color: "bg-green-50 text-green-700 border-green-200" },
];

const billingTypeLabels: Record<number, string> = { 1: "Fixed Rate", 2: "Project Hours", 3: "Task Hours" };

const TABS = ["Overview", "Tasks", "Timesheets", "Milestones", "Files", "Discussions", "Gantt", "Tickets", "Contracts", "Sales", "Notes", "Credentials", "Activity"];

const TAB_VISIBILITY_IDS: Record<string, string[]> = {
  Overview: ["project_overview"],
  Tasks: ["project_tasks"],
  Timesheets: ["project_timesheets"],
  Milestones: ["project_milestones"],
  Files: ["project_files"],
  Discussions: ["project_discussions"],
  Gantt: ["project_gantt"],
  Tickets: ["project_tickets"],
  Contracts: ["project_contracts"],
  Sales: ["project_proposals", "project_estimates", "project_invoices", "project_subscriptions", "project_credit_notes"],
  Notes: ["project_notes"],
  Credentials: [], // staff only, never in the customer view
  Activity: ["project_activity"],
};

// "1h 30m 00s" — the CRM-wide time format.
const formatHM = (hoursFloat: number): string => formatHours(hoursFloat);

export default function ProjectView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { symbol } = useCurrency();
  const { user, isAdmin, canView } = usePermissions();
  const asCustomer = new URLSearchParams(location.search).get("asCustomer") === "1";

  const [activeTab, setActiveTab] = useState("Overview");
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [taskForm, setTaskForm] = useState({ name: "", description: "", priority: "2", assignee: "", duedate: "" });
  const [invoiceMode, setInvoiceMode] = useState<"single" | "task">("single");
  const [billTimesheets, setBillTimesheets] = useState(false);

  const { data: project, isLoading } = useQuery({
    queryKey: ["project", id],
    queryFn: () => projectService.getById(id!).then((r: any) => r.data || r),
    enabled: !!id,
  });

  const { data: allTasks = [], isLoading: tasksLoading } = useQuery<any[]>({
    // Starts with "tasks" on purpose: every task change anywhere in the app
    // (Tasks page, Kanban, task popup) invalidates ["tasks"], which also
    // refreshes this list — so a changed status shows here straight away.
    queryKey: ["tasks", "project", id],
    queryFn: () => taskService.getAll({ rel_id: id, rel_type: "project" }).then((r: any) => (Array.isArray(r) ? r : r?.data || [])),
    enabled: !!id,
  });

  // The backend already filters by project; keep only this project's tasks for safety.
  const tasks = useMemo(
    () => allTasks.filter((t: any) => String(t.rel_id?._id || t.rel_id) === id),
    [allTasks, id]
  );

  const { data: allTimeEntries = [] } = useQuery<any[]>({
    queryKey: ["time-entries-source"],
    queryFn: () => timeEntryService.getTimeEntries().then((r: any) => (Array.isArray(r) ? r : r?.data || [])),
  });

  // Time logged on the project itself, or with the timer on one of its tasks
  // (the task timer saves the task id only, not the project).
  const timeEntries = useMemo(() => {
    const taskIds = new Set(tasks.map((t: any) => String(t._id)));
    return allTimeEntries.filter(
      (e: any) => e.project === id || (project?.name && e.project === project.name) || taskIds.has(String(e.task))
    );
  }, [allTimeEntries, id, project, tasks]);

  const { data: allExpenses = [] } = useQuery<any[]>({
    queryKey: ["expenses-source"],
    queryFn: () => salesService.getExpenses().then((r: any) => (Array.isArray(r) ? r : r?.data || [])),
  });

  const expenses = useMemo(
    () => allExpenses.filter((e: any) => String(e.project?._id || e.project) === id),
    [allExpenses, id]
  );

  const { data: staff = [] } = useQuery<any[]>({
    queryKey: ["staff", "assignable"],
    queryFn: staffService.getAssignable,
  });

  const statusMutation = useMutation({
    mutationFn: (status: number) => projectService.update(id!, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: tr("Status Updated"), description: tr("Project status updated successfully."), className: "bg-green-600 text-white font-bold rounded-2xl" });
    },
    onError: (err: any) => toast({ title: tr("Error"), description: err.message || "Failed to update status.", variant: "destructive" }),
  });

  const pinMutation = useMutation({
    mutationFn: (pinned: boolean) => projectService.update(id!, { pinned }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: project?.pinned ? "Project Unpinned" : "Project Pinned", description: "", className: "bg-green-600 text-white font-bold rounded-2xl" });
    },
    onError: (err: any) => toast({ title: tr("Error"), description: err.message || "Failed to update project.", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => projectService.delete(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: tr("Deleted"), description: tr("Project deleted successfully."), className: "bg-green-600 text-white font-bold rounded-2xl" });
      navigate("/admin/projects");
    },
    onError: (err: any) => toast({ title: tr("Error"), description: err.message || "Failed to delete project.", variant: "destructive" }),
  });

  const createTaskMutation = useMutation({
    mutationFn: (payload: any) => projectService.createTask(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["project-activity", id] });
      toast({ title: tr("Task Created"), description: tr("New task added to this project."), className: "bg-green-600 text-white font-bold rounded-2xl" });
      setShowTaskModal(false);
      setTaskForm({ name: "", description: "", priority: "2", assignee: "", duedate: "" });
    },
    onError: (err: any) => toast({ title: tr("Error"), description: err.message || "Failed to create task.", variant: "destructive" }),
  });

  const handleCreateTask = () => {
    if (!taskForm.name.trim()) {
      toast({ title: tr("Validation Error"), description: tr("Task name is required."), variant: "destructive" });
      return;
    }
    createTaskMutation.mutate({
      name: taskForm.name,
      description: taskForm.description,
      priority: Number(taskForm.priority),
      related_to: "project",
      rel_id: id,
      assignees: taskForm.assignee ? [taskForm.assignee] : [],
      duedate: taskForm.duedate || undefined,
    });
  };

  const handleCopyProject = async () => {
    if (!project) return;
    try {
      const { _id, createdAt, updatedAt, __v, ...rest } = project;
      const created: any = await projectService.create({
        ...rest,
        name: `${project.name} (Copy)`,
        status: 1,
        pinned: false,
        clientid: project.clientid?._id || project.clientid,
      });
      const newProject = created?.data || created;
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: tr("Project Copied"), description: tr("A duplicate project has been created."), className: "bg-green-600 text-white font-bold rounded-2xl" });
      navigate(`/admin/projects/edit/${newProject._id}`);
    } catch (err: any) {
      toast({ title: tr("Error"), description: err.message || "Failed to copy project.", variant: "destructive" });
    }
  };

  const handleExportProjectData = () => {
    if (!project) return;
    const rows = [
      ["Field", "Value"],
      ["Project Name", project.name],
      ["Customer", project.clientid?.company || "Unknown"],
      ["Status", statusConfig.find(s => s.id === project.status)?.label || ""],
      ["Billing Type", billingTypeLabels[project.billing_type] || ""],
      ["Total Rate", String(project.project_cost || 0)],
      ["Start Date", project.start_date ? formatDate(project.start_date) : ""],
      ["Deadline", project.deadline ? formatDate(project.deadline) : ""],
      ["Total Logged Hours", formatHM(timeEntries.reduce((s: number, e: any) => s + (Number(e.hours) || 0), 0))],
      ["Description", htmlToPlainText(project.description)],
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `project_${project.name.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({ title: tr("Exported"), description: tr("Project data exported as CSV.") });
  };

  const unbilledTasks = useMemo(() => tasks.filter((t: any) => t.billable && !t.billed), [tasks]);

  const handleInvoiceProject = () => {
    if (!project) return;
    let seedItems: any[] = [];
    if (invoiceMode === "single") {
      seedItems = [{ description: project.name, long_description: htmlToPlainText(project.description), qty: 1, rate: Number(project.project_cost) || 0, tax: "", unit: "" }];
    } else {
      seedItems = unbilledTasks.map((t: any) => ({
        description: t.name,
        long_description: htmlToPlainText(t.description),
        qty: 1,
        rate: Number(project.project_rate_per_hour) || Number(t.hourly_rate) || 0,
        tax: "",
        unit: "",
      }));
    }
    if (billTimesheets) {
      const billableEntries = timeEntries.filter((e: any) => e.billable);
      seedItems = [
        ...seedItems,
        ...billableEntries.map((e: any) => ({
          description: e.task || project.name,
          long_description: "",
          qty: Number(e.hours) || 0,
          rate: Number(project.project_rate_per_hour) || 0,
          tax: "",
          unit: "hrs",
        })),
      ];
    }
    setShowInvoiceModal(false);
    navigate(`/admin/invoices/create/${project.clientid?._id || project.clientid}`, { state: { projectId: id, seedItems } });
  };

  const startOfWeek = useMemo(() => {
    const d = new Date();
    const day = d.getDay();
    const diff = (day === 0 ? -6 : 1) - day;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diff);
    monday.setHours(0, 0, 0, 0);
    return monday;
  }, []);

  const chartData = useMemo(() => {
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    return days.map((dayName, idx) => {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + idx);
      const dayHours = timeEntries
        .filter((e: any) => new Date(e.date).toDateString() === date.toDateString())
        .reduce((sum: number, e: any) => sum + (Number(e.hours) || 0), 0);
      return { label: `${String(date.getDate()).padStart(2, "0")} - ${dayName}`, hours: dayHours };
    });
  }, [startOfWeek, timeEntries]);

  const totalLoggedHours = timeEntries.reduce((s: number, e: any) => s + (Number(e.hours) || 0), 0);

  const doneTasksCount = tasks.filter((t: any) => Number(t.status) === 5).length;
  const openTasksCount = tasks.length - doneTasksCount;
  const tasksPct = tasks.length > 0 ? Math.round((doneTasksCount / tasks.length) * 100) : 0;
  const progressPct = project?.progress_from_tasks ? tasksPct : (project?.progress || 0);

  const totalExpenses = expenses.reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);
  const billableExpenses = expenses.filter((e: any) => e.billable).reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);
  const billedExpenses = expenses.filter((e: any) => e.invoiceid).reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);
  const unbilledExpenses = expenses.filter((e: any) => e.billable && !e.invoiceid).reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);

  const visibleTabs = asCustomer
    ? TABS.filter(tab => TAB_VISIBILITY_IDS[tab].some(tid => (project?.visible_tabs || []).includes(tid)))
    : TABS.filter(tab => tab !== "Credentials" || canView("Credentials"));

  if (isLoading || !project) {
    return (
      <DashboardLayout>
        <div className="p-6 space-y-4">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-64 w-full" />
        </div>
      </DashboardLayout>
    );
  }

  const status = statusConfig.find(s => s.id === project.status) || statusConfig[0];

  return (
    <DashboardLayout>
      <div className="p-6 space-y-5 animate-in fade-in duration-500">
        {asCustomer && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-4 py-2 rounded-xl">
            {tr("Viewing as Customer — only tabs enabled in Project Settings are shown, and admin actions are hidden.")}
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate("/admin/projects")} className="rounded-full">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-foreground">{project.name}</h1>
                <span className="text-muted-foreground font-bold">-</span>
                <span className="text-sm font-black uppercase text-primary">{project.clientid?.company || "Unknown"}</span>
                {project.pinned && <Pin className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />}
              </div>
              <Badge variant="outline" className={cn("mt-1 text-[10px] font-black uppercase tracking-widest", status.color)}>
                {status.label}
              </Badge>
            </div>
          </div>

          {!asCustomer && (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setShowTaskModal(true)} className="rounded-xl font-black gap-2 text-xs uppercase tracking-widest">
                <Plus className="h-4 w-4" /> {tr("New Task")}
              </Button>
              <Button onClick={() => { setInvoiceMode("single"); setBillTimesheets(false); setShowInvoiceModal(true); }} className="rounded-xl font-black gap-2 text-xs uppercase tracking-widest">
                <Receipt className="h-4 w-4" /> {tr("Invoice Project")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="rounded-xl font-black gap-1 text-xs uppercase tracking-widest">
                    {tr("More")} <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => pinMutation.mutate(!project.pinned)}>
                    {project.pinned ? <PinOff className="h-4 w-4 mr-2" /> : <Pin className="h-4 w-4 mr-2" />}
                    {project.pinned ? "Unpin Project" : "Pin Project"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate(`/admin/projects/edit/${id}`)}>
                    <Pencil className="h-4 w-4 mr-2" /> {tr("Edit Project")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleCopyProject}>
                    <Copy className="h-4 w-4 mr-2" /> {tr("Copy Project")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => statusMutation.mutate(1)}>
                    <PlayCircle className="h-4 w-4 mr-2" /> {tr("Mark as Not Started")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => statusMutation.mutate(3)}>
                    <PauseCircle className="h-4 w-4 mr-2" /> {tr("Mark as On Hold")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => statusMutation.mutate(5)}>
                    <XCircle className="h-4 w-4 mr-2" /> {tr("Mark as Cancelled")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => statusMutation.mutate(4)}>
                    <CheckCircle2 className="h-4 w-4 mr-2" /> {tr("Mark as Finished")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleExportProjectData}>
                    <Download className="h-4 w-4 mr-2" /> {tr("Export project data")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate(`/admin/projects/view/${id}?asCustomer=1`)}>
                    <Eye className="h-4 w-4 mr-2" /> {tr("View project as customer")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => setShowDeleteConfirm(true)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" /> {tr("Delete Project")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        {/* Progress bar */}
        <div className="space-y-1">
          <p className="text-xs font-bold text-muted-foreground">{tr("Project Progress")} {progressPct}%</p>
          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-border/50 overflow-x-auto">
          {visibleTabs.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "px-3 py-2 text-xs font-bold whitespace-nowrap border-b-2 -mb-px transition-colors",
                activeTab === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab content */}
        {activeTab === "Overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="rounded-2xl border-border/50 shadow-sm h-fit">
              <CardContent className="p-6">
                <h3 className="text-sm font-black text-foreground mb-5">{tr("Overview")}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Project #")}</p>
                    <p className="text-sm font-bold">{project._id?.substring(0, 8).toUpperCase()}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Customer")}</p>
                    <p
                      onClick={() => navigate(`/admin/customers/${project.clientid?._id}`)}
                      className="text-sm font-bold text-primary hover:underline cursor-pointer"
                    >
                      {project.clientid?.company || "Unknown"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Billing Type")}</p>
                    <p className="text-sm font-bold">{billingTypeLabels[project.billing_type] || "Fixed Rate"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Total Rate")}</p>
                    <p className="text-sm font-bold">{symbol}{Number(project.project_cost || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Status")}</p>
                    <p className="text-sm font-bold">{status.label}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Date Created")}</p>
                    <p className="text-sm font-bold">{project.project_created || project.createdAt ? formatDate(project.project_created || project.createdAt) : "-"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Start Date")}</p>
                    <p className="text-sm font-bold">{project.start_date ? formatDate(project.start_date) : "-"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Total Logged Hours")}</p>
                    <p className="text-sm font-bold">{formatHM(totalLoggedHours)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{tr("Description")}</p>
                    <RichTextContent value={project.description} className="text-sm text-muted-foreground" empty={<p className="text-sm text-muted-foreground">{tr("No description for this project")}</p>} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <h3 className="text-sm font-black text-foreground">{project.name}</h3>

              <Card className="rounded-2xl border-border/50 shadow-sm">
                <CardContent className="p-5 space-y-2">
                  <p className="text-sm font-bold text-foreground">{openTasksCount} / {tasks.length} {tr("Open Tasks")}</p>
                  <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${tasksPct}%` }} />
                  </div>
                  <p className="text-xs text-muted-foreground">{tasksPct}%</p>
                </CardContent>
              </Card>

              <div className="flex items-center gap-2 text-sm font-black text-foreground">
                <Wallet className="h-4 w-4 text-primary" /> {tr("Expenses")}
              </div>
              <Card className="rounded-2xl border-border/50 shadow-sm">
                <CardContent className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                  <div>
                    <p className="text-muted-foreground font-bold uppercase text-[10px]">{tr("Total Expenses")}</p>
                    <p className="font-bold text-foreground">{symbol}{totalExpenses.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-blue-600 font-bold uppercase text-[10px]">{tr("Billable Expenses")}</p>
                    <p className="font-bold text-foreground">{symbol}{billableExpenses.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-emerald-600 font-bold uppercase text-[10px]">{tr("Billed Expenses")}</p>
                    <p className="font-bold text-foreground">{symbol}{billedExpenses.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-rose-600 font-bold uppercase text-[10px]">{tr("Unbilled Expenses")}</p>
                    <p className="font-bold text-foreground">{symbol}{unbilledExpenses.toFixed(2)}</p>
                  </div>
                </CardContent>
              </Card>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-black text-foreground">
                  <Clock className="h-4 w-4 text-primary" /> {tr("Total Logged Hours")}
                </div>
                <span className="text-xs font-bold text-primary">{tr("This Week")}</span>
              </div>
              <Card className="rounded-2xl border-border/50 shadow-sm">
                <CardContent className="p-5">
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="label" className="text-[10px]" />
                      <YAxis className="text-[10px]" unit="h" allowDecimals={false} />
                      <Tooltip formatter={(v: any) => [formatHM(Number(v)), "Logged Hours"]} />
                      <Bar dataKey="hours" name="Logged Hours" fill="hsl(199, 89%, 48%)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {activeTab === "Tasks" && (
          <ProjectTasksTab tasks={tasks} isLoading={tasksLoading} staff={staff} readOnly={asCustomer} />
        )}
        {activeTab === "Timesheets" && <ProjectTimesheetsTab entries={timeEntries} tasks={tasks} staff={staff} />}
        {activeTab === "Milestones" && <ProjectMilestonesTab projectId={id!} readOnly={asCustomer} />}
        {activeTab === "Files" && <ProjectFilesTab projectId={id!} readOnly={asCustomer} />}
        {activeTab === "Discussions" && (
          <ProjectDiscussionsTab projectId={id!} currentUserId={user?._id} isAdmin={isAdmin} />
        )}
        {activeTab === "Gantt" && <ProjectGanttTab tasks={tasks} project={project} />}
        {activeTab === "Tickets" && <ProjectTicketsTab projectId={id!} />}
        {activeTab === "Contracts" && <ProjectContractsTab projectId={id!} />}
        {activeTab === "Sales" && <ProjectSalesTab projectId={id!} expenses={expenses} />}
        {activeTab === "Notes" && <ProjectNotesTab projectId={id!} readOnly={asCustomer} />}
        {activeTab === "Credentials" && !asCustomer && <CredentialsPanel projectId={id!} embedded />}
        {activeTab === "Activity" && <ProjectActivityTab projectId={id!} />}
      </div>

      {/* New Task Dialog */}
      <Dialog open={showTaskModal} onOpenChange={(open) => { setShowTaskModal(open); if (!open) setTaskForm({ name: "", description: "", priority: "2", assignee: "", duedate: "" }); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{tr("New Task")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-sm font-medium block mb-1.5">{tr("Task Name")}</Label>
              <Input value={taskForm.name} onChange={(e) => setTaskForm(p => ({ ...p, name: e.target.value }))} className="rounded-lg border-border/60" />
            </div>
            <div>
              <Label className="text-sm font-medium block mb-1.5">{tr("Description")}</Label>
              <RichTextEditor
                value={taskForm.description}
                onChange={(html) => setTaskForm(p => ({ ...p, description: html }))}
                placeholder={tr("Add task description...")}
                minHeight={120}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium block mb-1.5">{tr("Priority")}</Label>
                <Select value={taskForm.priority} onValueChange={(v) => setTaskForm(p => ({ ...p, priority: v }))}>
                  <SelectTrigger className="rounded-lg border-border/60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">{tr("Low")}</SelectItem>
                    <SelectItem value="2">{tr("Medium")}</SelectItem>
                    <SelectItem value="3">{tr("High")}</SelectItem>
                    <SelectItem value="4">{tr("Urgent")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-sm font-medium block mb-1.5">{tr("Due Date")}</Label>
                <Input type="date" value={taskForm.duedate} onChange={(e) => setTaskForm(p => ({ ...p, duedate: e.target.value }))} className="rounded-lg border-border/60" />
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium block mb-1.5">{tr("Assignee")}</Label>
              <Select value={taskForm.assignee} onValueChange={(v) => setTaskForm(p => ({ ...p, assignee: v }))}>
                <SelectTrigger className="rounded-lg border-border/60">
                  <SelectValue placeholder={tr("Select staff")} />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((s: any) => (
                    <SelectItem key={s._id} value={s._id}>{s.firstname} {s.lastname}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowTaskModal(false); setTaskForm({ name: "", description: "", priority: "2", assignee: "", duedate: "" }); }}>{tr("Cancel")}</Button>
            <Button onClick={handleCreateTask} disabled={createTaskMutation.isPending}>
              {createTaskMutation.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Invoice Project Dialog */}
      <Dialog open={showInvoiceModal} onOpenChange={setShowInvoiceModal}>
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{tr("Project Invoice Info")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="radio"
                  name="invoiceMode"
                  checked={invoiceMode === "single"}
                  onChange={() => setInvoiceMode("single")}
                  className="h-4 w-4 accent-primary"
                />
                {tr("Single line [")}{billingTypeLabels[project.billing_type] || "Fixed Rate"}]
              </label>
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="radio"
                  name="invoiceMode"
                  checked={invoiceMode === "task"}
                  onChange={() => setInvoiceMode("task")}
                  className="h-4 w-4 accent-primary"
                />
                {tr("Task per item")}
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="bill-timesheets" checked={billTimesheets} onCheckedChange={(c) => setBillTimesheets(!!c)} />
              <Label htmlFor="bill-timesheets" className="text-sm font-medium cursor-pointer">{tr("All timesheets individually")}</Label>
            </div>
            {unbilledTasks.length === 0 && (
              <p className="text-sm text-muted-foreground italic bg-muted/30 p-3 rounded-xl">
                {tr("No tasks to bill. Feel free to add whatever you want in the invoice items.")}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowInvoiceModal(false)}>{tr("Close")}</Button>
            <Button onClick={handleInvoiceProject}>{tr("Invoice Project")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("Delete this project?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr("This will permanently delete \"")}{project.name}{tr("\". This action cannot be undone.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteMutation.mutate()}
            >
              {tr("Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
