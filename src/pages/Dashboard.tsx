import React, { useState, useMemo } from "react";
import { AdminDashboardSkeleton } from "@/components/ui/page-skeleton";
import { useMinimumLoading } from "@/hooks/useMinimumLoading";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FolderKanban,
  CheckSquare,
  Users,
  FileText,
  Receipt,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Megaphone,
  Bell,
  ListTodo,
  ClipboardList,
  Loader2,
  ArrowRight,
  ArrowUpRight,
  FileBarChart,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

import { driver, type Driver } from "driver.js";
import { useAutoTour, beginFullTour, chainDriver, tourDriverConfig } from "@/components/shared/PageTourButton";
import "driver.js/dist/driver.css";
import { usePermissionContext } from "@/context/PermissionContext";
import { useQuery, useMutation } from "@tanstack/react-query";
import { salesService } from "@/api/services/sales.service";
import { estimateService } from "@/api/services/estimate.service";
import { taskService } from "@/api/services/task.service";
import { projectService } from "@/api/services/project.service";
import { supportService } from "@/api/services/support.service";
import { utilityService } from "@/api/services/utility.service";
import { leadService } from "@/api/services/lead.service";
import { quotationService } from "@/api/services/quotation.service";
import { reminderService } from "@/api/services/reminder.service";
import { formatDate } from "@/lib/dateFormat";
import { useCurrency } from "@/context/CurrencyContext";
import { isPastGrace } from "@/lib/tenantExpiry";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty } from "@/components/ui/table";
import { Linkify } from "@/components/chat/LinkifiedText";
import { tr } from "@/lib/i18nText";
import { InfoHint } from "@/components/ui/info-hint";
import { WidgetBoard, DashboardOptionsButton, DashboardOptionsPanel, useDashboardLayout, type DashboardWidget } from "@/components/dashboard/DashboardWidgets";
import { TeamActivityCard } from "@/components/dashboard/TeamActivityCard";
import { DashboardCalendar } from "@/components/dashboard/DashboardCalendar";

const OverviewSection = ({ title, icon: Icon, items }: { title: string; icon: React.ElementType; items: { label: string; value: number; percentage: string; color?: string }[] }) => (
  <div className="space-y-3">
    <div className="flex items-center gap-2 font-semibold text-sm">
      <Icon className="h-4 w-4 text-muted-foreground" />
      {title}
    </div>
    {items.map((item) => (
      <div key={item.label} className="flex items-center justify-between gap-2 text-sm min-w-0">
        {/* One line only: long labels ("Partially Paid") are cut with "…" instead of wrapping over the bar. */}
        <span className={cn("min-w-0 flex-1 truncate whitespace-nowrap", item.color || "text-foreground")} title={`${item.value} ${item.label}`}>{item.value} {item.label}</span>
        <div className="flex items-center gap-2 shrink-0">
          {parseFloat(item.percentage) > 0 && (
            <Progress value={Math.min(100, Math.max(0, parseFloat(item.percentage) || 0))} className="w-10 xl:w-14 h-1.5" />
          )}
          <span className="text-muted-foreground text-xs w-11 text-right whitespace-nowrap tabular-nums">{item.percentage}%</span>
        </div>
      </div>
    ))}
  </div>
);

const PlanExpiredModal = ({ plan }: { plan: any }) => {
  const { formatAmount } = useCurrency();
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300">
        <div className="p-8 space-y-6">
          <div className="flex items-center gap-4 text-red-600">
            <div className="p-3.5 bg-red-50 dark:bg-red-950/30 rounded-2xl flex-shrink-0">
              <AlertTriangle className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-900 dark:text-zinc-50 tracking-tight">{tr("Subscription Expired")}</h2>
              <p className="text-sm text-muted-foreground mt-1 font-medium">
                {tr("Your plan has expired. Please renew your subscription to reactivate your dashboard and CRM services.")}
              </p>
            </div>
          </div>

          {/* Plan Details Card */}
          {plan ? (
            <div className="bg-gray-50 dark:bg-zinc-800/30 rounded-2xl p-5 border border-gray-100 dark:border-zinc-800/80 flex justify-between items-center">
              <div>
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{tr("Your Plan")}</span>
                <h3 className="text-lg font-black text-gray-800 dark:text-zinc-200 mt-0.5">{plan.name}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {tr("Billing cycle:")} <span className="font-semibold capitalize">{plan.billing_cycle || "Monthly"}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="text-3xl font-black text-gray-900 dark:text-zinc-50">{formatAmount(plan.price ?? 0)}</span>
                <span className="text-xs text-muted-foreground">/{plan.billing_cycle === 'yearly' ? 'yr' : plan.billing_cycle === 'lifetime' ? 'life' : 'mo'}</span>
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 dark:bg-zinc-800/30 rounded-2xl p-5 border border-gray-100 dark:border-zinc-800/80 text-center">
              <p className="text-sm text-muted-foreground font-medium">{tr("No active plan information found.")}</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-zinc-800/80">
            <Button
              onClick={() => window.location.href = '/admin/pricing'}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-blue-500/20"
            >
              {tr("Renew Plan")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

const Dashboard = () => {
  const { user, isModuleEnabled, canView, isStaff, isAdmin } = usePermissionContext();
  const { symbol, formatAmount } = useCurrency();
  const navigate = useNavigate();
  const basePath = isStaff ? "/staff" : "/admin";

  // The "expiring soon" banner lives in DashboardLayout (every page) now.
  // The expired popup/lock starts after the grace period (lib/tenantExpiry.ts).
  const isExpired = !user?.is_superadmin && isPastGrace(user?.tenant as any);

  // Show expired popup immediately on every page load when expired — no delay, no dismiss state.
  // useState initialises directly from isExpired so it's true on first render when expired.
  const [showExpiredPopup] = useState(() => isExpired);

  // 1. Fetching all dynamic datasets from backend APIs
  const { data: invoicesList = [], isLoading } = useQuery({
    queryKey: ["dashboard-invoices"],
    queryFn: async () => {
      const res = await salesService.getInvoices();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("finance") && canView("Invoices")
  });

  // Payments cards (Outstanding / Past Due / Paid) — worked out on the server
  // from invoice totals minus recorded payments.
  const { data: paymentSummary } = useQuery({
    queryKey: ["dashboard-payment-summary"],
    queryFn: () => salesService.getInvoicePaymentSummary(),
    enabled: !isExpired && isModuleEnabled("finance") && canView("Invoices")
  });

  const { data: estimatesList = [] } = useQuery({
    queryKey: ["dashboard-estimates"],
    queryFn: async () => {
      const res = await estimateService.getEstimates();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("estimates") && canView("Estimates")
  });

  const { data: proposalsList = [] } = useQuery({
    queryKey: ["dashboard-proposals"],
    queryFn: async () => {
      const res = await salesService.getProposals();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("proposals") && canView("Proposals")
  });

  const { data: quotationsList = [] } = useQuery({
    queryKey: ["dashboard-quotations"],
    queryFn: async () => {
      const res = await quotationService.getQuotations();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("sales") && canView("Quotations")
  });

  const { data: rawTasksList = [] } = useQuery({
    queryKey: ["dashboard-tasks"],
    queryFn: async () => {
      const res = await taskService.getAll();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("tasks") && canView("Tasks")
  });

  const tasksList = useMemo(() => {
    if (isStaff && !isAdmin && user?._id) {
      const currentUserId = String(user._id);
      return rawTasksList.filter((t: any) => {
        const isAssigned = Array.isArray(t.assignees) && t.assignees.some((a: any) =>
          String(typeof a === 'object' ? a?._id || a?.value : a) === currentUserId
        );
        const isFollower = Array.isArray(t.followers) && t.followers.some((f: any) =>
          String(typeof f === 'object' ? f?._id || f?.value : f) === currentUserId
        );
        const isCreator = String(typeof t.created_by === 'object' ? t.created_by?._id : t.created_by) === currentUserId;
        return isAssigned || isFollower || isCreator;
      });
    }
    return rawTasksList;
  }, [rawTasksList, isStaff, isAdmin, user?._id]);

  const { data: projectsList = [] } = useQuery({
    queryKey: ["dashboard-projects"],
    queryFn: async () => {
      const res = await projectService.getAll();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("projects") && canView("Projects")
  });

  const { data: ticketsList = [] } = useQuery({
    queryKey: ["dashboard-tickets"],
    queryFn: async () => {
      const res = await supportService.getTickets();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("support") && canView("Support")
  });

  const { data: announcementsList = [] } = useQuery({
    queryKey: ["dashboard-announcements"],
    queryFn: async () => {
      const res = await utilityService.getAnnouncements();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("announcements") && canView("Announcements")
  });

  const { data: leadsList = [] } = useQuery({
    queryKey: ["dashboard-leads"],
    queryFn: async () => {
      const res = await leadService.getAll();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("leads") && canView("Leads")
  });

  const { data: todosList = [], refetch: refetchTodos } = useQuery({
    queryKey: ["dashboard-todos"],
    queryFn: async () => {
      const res = await utilityService.getTodos();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired
  });

  const { data: expensesList = [] } = useQuery({
    queryKey: ["dashboard-expenses"],
    queryFn: async () => {
      const res = await salesService.getExpenses();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("expenses") && canView("Expenses")
  });

  const { data: activityLogsList = [] } = useQuery({
    queryKey: ["dashboard-activity-logs"],
    queryFn: async () => {
      const res = await utilityService.getActivityLogs();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired && isModuleEnabled("utility") && canView("Activity Log")
  });

  // Fetch pending reminders across tenant
  const { data: remindersRes = [] } = useQuery({
    queryKey: ["dashboard-reminders"],
    queryFn: async () => {
      const res = await reminderService.getAll("pending");
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: !isExpired
  });

  // mutations for Todo
  const toggleTodoMutation = useMutation({
    mutationFn: async ({ id, completed, finished }: { id: string; completed?: boolean; finished?: boolean }) => {
      const isDone = finished !== undefined ? finished : !!completed;
      return utilityService.updateTodo(id, { finished: isDone, completed: isDone });
    },
    onSuccess: () => {
      refetchTodos();
    }
  });

  const createTodoMutation = useMutation({
    mutationFn: async (title: string) => {
      const text = String(title || "").trim();
      return utilityService.createTodo({ description: text, title: text, finished: false, completed: false, priority: "Medium" });
    },
    onSuccess: () => {
      refetchTodos();
    }
  });

  const toggleTodo = (id: string) => {
    const todo = todosList.find((t: any) => t._id === id || t.id === id);
    if (todo) {
      const currentDone = todo.finished !== undefined ? !!todo.finished : !!todo.completed;
      toggleTodoMutation.mutate({ id: todo._id || todo.id, finished: !currentDone, completed: !currentDone });
    }
  };

  const handleNewTodo = () => {
    const title = window.prompt("Enter new to-do item title:");
    if (title && title.trim()) {
      createTodoMutation.mutate(title.trim());
    }
  };

  // Helper status converters
  const getTaskPriorityLabel = (priority: any) => {
    const p = Number(priority);
    if (p === 1) return "Low";
    if (p === 2) return "Medium";
    if (p === 3) return "High";
    if (p === 4) return "Urgent";
    return String(priority || "Medium");
  };

  const getTaskStatusLabel = (status: any) => {
    const s = Number(status);
    if (s === 1) return "Not Started";
    if (s === 2) return "In Progress";
    if (s === 3) return "Testing";
    if (s === 4) return "Awaiting Feedback";
    if (s === 5) return "Done";
    return String(status || "Not Started");
  };

  const getProjectStatusLabel = (status: any) => {
    const s = Number(status);
    if (s === 1) return "Not Started";
    if (s === 2) return "Active";
    if (s === 3) return "On Hold";
    if (s === 4) return "Completed";
    if (s === 5) return "Cancelled";
    return String(status || "Active");
  };

  const activeTodos = todosList.filter((t: any) => !(t.finished !== undefined ? t.finished : t.completed));

  const completedTodos = todosList.filter((t: any) => !!(t.finished !== undefined ? t.finished : t.completed));

  // Helper for invoice awaiting payment & paid checks
  const isAwaitingPayment = (status: any) => {
    const s = String(status || "").toLowerCase().replace("_", " ");
    return s === "unpaid" || s === "pending" || s === "1" || s === "overdue" || s === "4" || s === "partially paid" || s === "3" || s === "sent" || s === "sent later";
  };
  const isPaidInvoice = (status: any) => {
    const s = String(status || "").toLowerCase();
    return s === "paid" || s === "2" || s === "recorded";
  };

  // 1. Outstanding / Overdue / Paid Invoices total calculations
  const outstandingInvoicesTotal = invoicesList
    .filter((inv: any) => isAwaitingPayment(inv.status))
    .reduce((sum: number, inv: any) => sum + (inv.total || 0), 0);

  const overdueInvoicesTotal = invoicesList
    .filter((inv: any) => {
      const status = String(inv.status || "").toLowerCase();
      return status === "overdue" || status === "4";
    })
    .reduce((sum: number, inv: any) => sum + (inv.total || 0), 0);

  const paidInvoicesTotal = invoicesList
    .filter((inv: any) => isPaidInvoice(inv.status))
    .reduce((sum: number, inv: any) => sum + (inv.total || 0), 0);

  // 2. Stat cards
  // - Invoices Awaiting Payment
  const unpaidInvoicesCount = invoicesList.filter((inv: any) => isAwaitingPayment(inv.status)).length;
  const totalInvoicesCount = invoicesList.length;
  const invoicesProgress = totalInvoicesCount > 0 ? (unpaidInvoicesCount / totalInvoicesCount) * 100 : 0;

  // - Converted Leads
  // Same rule as the Leads page "Converted" filter (converted = true), so the
  // number here matches the list the card opens.
  const convertedLeadsCount = leadsList.filter((l: any) => l.converted === true).length;
  const totalLeadsCount = leadsList.length;
  const leadsProgress = totalLeadsCount > 0 ? (convertedLeadsCount / totalLeadsCount) * 100 : 0;

  // - Projects In Progress
  const activeProjectsCount = projectsList.filter((p: any) => {
    const status = Number(p.status);
    return status === 2 || String(p.status).toLowerCase().includes("active") || String(p.status).toLowerCase().includes("progress");
  }).length;
  const totalProjectsCount = projectsList.length;
  const projectsProgress = totalProjectsCount > 0 ? (activeProjectsCount / totalProjectsCount) * 100 : 0;

  // - Tasks Not Finished
  const unfinishedTasksCount = tasksList.filter((t: any) => {
    const status = Number(t.status);
    return status !== 5 && !String(t.status).toLowerCase().includes("complete") && !String(t.status).toLowerCase().includes("done");
  }).length;
  const totalTasksCount = tasksList.length;
  const tasksProgress = totalTasksCount > 0 ? (unfinishedTasksCount / totalTasksCount) * 100 : 0;

  const statCards = [
    isModuleEnabled("finance") && canView("Invoices") && {
      label: "Invoices Awaiting Payment",
      value: `${unpaidInvoicesCount} / ${totalInvoicesCount}`,
      icon: FileText,
      progress: invoicesProgress,
      link: `${basePath}/invoices?status=awaiting_payment`,
    },
    isModuleEnabled("leads") && canView("Leads") && {
      label: "Converted Leads",
      value: `${convertedLeadsCount} / ${totalLeadsCount}`,
      icon: TrendingUp,
      progress: leadsProgress,
      link: `${basePath}/leads?converted=yes`,
    },
    isModuleEnabled("projects") && canView("Projects") && {
      label: "Projects In Progress",
      value: `${activeProjectsCount} / ${totalProjectsCount}`,
      icon: FolderKanban,
      progress: projectsProgress,
      link: `${basePath}/projects`,
    },
    isModuleEnabled("tasks") && canView("Tasks") && {
      label: "Tasks Not Finished",
      value: `${unfinishedTasksCount} / ${totalTasksCount}`,
      icon: CheckSquare,
      progress: tasksProgress,
      link: `${basePath}/tasks`,
    },
  ].filter(Boolean) as { label: string; value: string; icon: any; progress: number; link?: string }[];

  // - Invoice Overview Section Items
  const invoiceOverviewDraft = invoicesList.filter((i: any) => String(i.status || "").toLowerCase() === "draft").length;
  const invoiceOverviewNotSent = invoicesList.filter((i: any) => String(i.status || "").toLowerCase().replace("_", " ") === "not sent").length;
  const invoiceOverviewUnpaid = invoicesList.filter((i: any) => {
    const s = String(i.status || "").toLowerCase().replace("_", " ");
    return s === "unpaid" || s === "pending" || s === "1" || s === "sent" || s === "sent later";
  }).length;
  const invoiceOverviewPartiallyPaid = invoicesList.filter((i: any) => {
    const status = String(i.status || "").toLowerCase().replace("_", " ");
    return status === "partially paid" || status === "3";
  }).length;
  const invoiceOverviewOverdue = invoicesList.filter((i: any) => String(i.status || "").toLowerCase() === "overdue" || String(i.status) === "4").length;
  const invoiceOverviewPaid = invoicesList.filter((i: any) => isPaidInvoice(i.status)).length;
  const invoiceOverviewTotal = invoicesList.length || 1;

  const invoiceItems = [
    { label: "Draft", value: invoiceOverviewDraft, percentage: ((invoiceOverviewDraft / invoiceOverviewTotal) * 100).toFixed(2) },
    { label: "Not Sent", value: invoiceOverviewNotSent, percentage: ((invoiceOverviewNotSent / invoiceOverviewTotal) * 100).toFixed(2) },
    { label: "Unpaid", value: invoiceOverviewUnpaid, percentage: ((invoiceOverviewUnpaid / invoiceOverviewTotal) * 100).toFixed(2), color: "text-destructive" },
    { label: "Partially Paid", value: invoiceOverviewPartiallyPaid, percentage: ((invoiceOverviewPartiallyPaid / invoiceOverviewTotal) * 100).toFixed(2), color: "text-yellow-600" },
    { label: "Overdue", value: invoiceOverviewOverdue, percentage: ((invoiceOverviewOverdue / invoiceOverviewTotal) * 100).toFixed(2), color: "text-destructive" },
    { label: "Paid", value: invoiceOverviewPaid, percentage: ((invoiceOverviewPaid / invoiceOverviewTotal) * 100).toFixed(2), color: "text-green-600" },
  ];

  // - Estimate Overview Section Items
  const estimateOverviewDraft = estimatesList.filter((e: any) => String(e.status || "").toLowerCase() === "draft").length;
  const estimateOverviewNotSent = estimatesList.filter((e: any) => String(e.status || "").toLowerCase().replace("_", " ") === "not sent").length;
  const estimateOverviewSent = estimatesList.filter((e: any) => String(e.status || "").toLowerCase() === "sent").length;
  const estimateOverviewExpired = estimatesList.filter((e: any) => String(e.status || "").toLowerCase() === "expired").length;
  const estimateOverviewDeclined = estimatesList.filter((e: any) => String(e.status || "").toLowerCase() === "declined").length;
  const estimateOverviewAccepted = estimatesList.filter((e: any) => String(e.status || "").toLowerCase() === "accepted").length;
  const estimateOverviewTotal = estimatesList.length || 1;

  const estimateItems = [
    { label: "Draft", value: estimateOverviewDraft, percentage: ((estimateOverviewDraft / estimateOverviewTotal) * 100).toFixed(2) },
    { label: "Not Sent", value: estimateOverviewNotSent, percentage: ((estimateOverviewNotSent / estimateOverviewTotal) * 100).toFixed(2) },
    { label: "Sent", value: estimateOverviewSent, percentage: ((estimateOverviewSent / estimateOverviewTotal) * 100).toFixed(2), color: "text-primary" },
    { label: "Expired", value: estimateOverviewExpired, percentage: ((estimateOverviewExpired / estimateOverviewTotal) * 100).toFixed(2) },
    { label: "Declined", value: estimateOverviewDeclined, percentage: ((estimateOverviewDeclined / estimateOverviewTotal) * 100).toFixed(2), color: "text-destructive" },
    { label: "Accepted", value: estimateOverviewAccepted, percentage: ((estimateOverviewAccepted / estimateOverviewTotal) * 100).toFixed(2), color: "text-green-600" },
  ];

  // - Proposal Overview Section Items
  const proposalOverviewDraft = proposalsList.filter((p: any) => Number(p.status) === 1 || String(p.status).toLowerCase() === "draft").length;
  const proposalOverviewSent = proposalsList.filter((p: any) => Number(p.status) === 2 || String(p.status).toLowerCase() === "sent").length;
  const proposalOverviewOpen = proposalsList.filter((p: any) => Number(p.status) === 3 || String(p.status).toLowerCase() === "open").length;
  const proposalOverviewRevised = proposalsList.filter((p: any) => Number(p.status) === 4 || String(p.status).toLowerCase() === "revised").length;
  const proposalOverviewDeclined = proposalsList.filter((p: any) => Number(p.status) === 5 || String(p.status).toLowerCase() === "declined").length;
  const proposalOverviewAccepted = proposalsList.filter((p: any) => Number(p.status) === 6 || String(p.status).toLowerCase() === "accepted").length;
  const proposalOverviewTotal = proposalsList.length || 1;

  const proposalItems = [
    { label: "Draft", value: proposalOverviewDraft, percentage: ((proposalOverviewDraft / proposalOverviewTotal) * 100).toFixed(2) },
    { label: "Sent", value: proposalOverviewSent, percentage: ((proposalOverviewSent / proposalOverviewTotal) * 100).toFixed(2), color: "text-primary" },
    { label: "Open", value: proposalOverviewOpen, percentage: ((proposalOverviewOpen / proposalOverviewTotal) * 100).toFixed(2) },
    { label: "Revised", value: proposalOverviewRevised, percentage: ((proposalOverviewRevised / proposalOverviewTotal) * 100).toFixed(2), color: "text-yellow-600" },
    { label: "Declined", value: proposalOverviewDeclined, percentage: ((proposalOverviewDeclined / proposalOverviewTotal) * 100).toFixed(2), color: "text-destructive" },
    { label: "Accepted", value: proposalOverviewAccepted, percentage: ((proposalOverviewAccepted / proposalOverviewTotal) * 100).toFixed(2), color: "text-green-600" },
  ];

  // - Quotation Overview Section Items
  const quotationOverviewDraft = quotationsList.filter((q: any) => String(q.status || "").toLowerCase() === "draft").length;
  const quotationOverviewSent = quotationsList.filter((q: any) => String(q.status || "").toLowerCase() === "sent").length;
  const quotationOverviewPending = quotationsList.filter((q: any) => String(q.status || "").toLowerCase() === "pending").length;
  const quotationOverviewRejected = quotationsList.filter((q: any) => String(q.status || "").toLowerCase() === "rejected").length;
  const quotationOverviewExpired = quotationsList.filter((q: any) => String(q.status || "").toLowerCase() === "expired").length;
  const quotationOverviewAccepted = quotationsList.filter((q: any) => String(q.status || "").toLowerCase() === "accepted").length;
  const quotationOverviewTotal = quotationsList.length || 1;

  const quotationItems = [
    { label: "Draft", value: quotationOverviewDraft, percentage: ((quotationOverviewDraft / quotationOverviewTotal) * 100).toFixed(2) },
    { label: "Sent", value: quotationOverviewSent, percentage: ((quotationOverviewSent / quotationOverviewTotal) * 100).toFixed(2), color: "text-blue-600" },
    { label: "Pending", value: quotationOverviewPending, percentage: ((quotationOverviewPending / quotationOverviewTotal) * 100).toFixed(2), color: "text-amber-600" },
    { label: "Rejected", value: quotationOverviewRejected, percentage: ((quotationOverviewRejected / quotationOverviewTotal) * 100).toFixed(2), color: "text-destructive" },
    { label: "Expired", value: quotationOverviewExpired, percentage: ((quotationOverviewExpired / quotationOverviewTotal) * 100).toFixed(2), color: "text-slate-500" },
    { label: "Accepted", value: quotationOverviewAccepted, percentage: ((quotationOverviewAccepted / quotationOverviewTotal) * 100).toFixed(2), color: "text-green-600" },
  ];

  // Leads overview data chart
  const leadsChartData = React.useMemo(() => {
    const groups: Record<string, { value: number; fill: string }> = {
      "Pending": { value: 0, fill: "hsl(270, 60%, 50%)" },
      "Followup": { value: 0, fill: "hsl(45, 90%, 50%)" },
      "Hot Lead": { value: 0, fill: "hsl(142, 71%, 45%)" },
      "Cold Lead": { value: 0, fill: "hsl(25, 90%, 55%)" },
      "Warm Lead": { value: 0, fill: "hsl(45, 70%, 45%)" },
      "Dead Lead": { value: 0, fill: "hsl(0, 70%, 55%)" },
      "Customer": { value: 0, fill: "hsl(142, 60%, 40%)" },
      "Lost Leads": { value: 0, fill: "hsl(0, 80%, 50%)" },
    };

    leadsList.forEach((lead: any) => {
      const statusName = (typeof lead.status === "object" && lead.status?.name) || String(lead.status || "Pending");
      if (groups[statusName]) {
        groups[statusName].value++;
      } else {
        const normalized = statusName.toLowerCase();
        if (normalized.includes("follow")) groups["Followup"].value++;
        else if (normalized.includes("hot")) groups["Hot Lead"].value++;
        else if (normalized.includes("cold")) groups["Cold Lead"].value++;
        else if (normalized.includes("warm")) groups["Warm Lead"].value++;
        else if (normalized.includes("dead")) groups["Dead Lead"].value++;
        else if (normalized.includes("customer")) groups["Customer"].value++;
        else if (normalized.includes("lost")) groups["Lost Leads"].value++;
        else groups["Pending"].value++;
      }
    });


    return Object.entries(groups)
      .map(([name, item]) => ({ name, ...item }))
      .filter(item => item.value > 0);
  }, [leadsList]);

  // Project status chart data
  const projectStatusChartData = React.useMemo(() => {
    const groups: Record<string, { value: number; fill: string }> = {
      "Not Started": { value: 0, fill: "hsl(215, 20%, 35%)" },
      "In Progress": { value: 0, fill: "hsl(213, 44%, 25%)" },
      "On Hold": { value: 0, fill: "hsl(25, 90%, 55%)" },
      "Cancelled": { value: 0, fill: "hsl(215, 16%, 75%)" },
      "Finished": { value: 0, fill: "hsl(142, 71%, 45%)" },
    };

    projectsList.forEach((p: any) => {
      const statusLabel = getProjectStatusLabel(p.status);
      if (statusLabel === "Active" || statusLabel === "In Progress") {
        groups["In Progress"].value++;
      } else if (statusLabel === "Completed" || statusLabel === "Finished") {
        groups["Finished"].value++;
      } else if (groups[statusLabel]) {
        groups[statusLabel].value++;
      }
    });


    return Object.entries(groups)
      .map(([name, item]) => ({ name, ...item }))
      .filter(item => item.value > 0);
  }, [projectsList]);

  // Task progress chart data
  const taskProgressChartData = React.useMemo(() => {
    const groups: Record<string, { value: number; fill: string }> = {
      "To Do": { value: 0, fill: "hsl(215, 16%, 47%)" },
      "In Progress": { value: 0, fill: "hsl(213, 44%, 25%)" },
      "Done": { value: 0, fill: "hsl(142, 71%, 45%)" },
    };

    tasksList.forEach((t: any) => {
      const statusLabel = getTaskStatusLabel(t.status);
      if (groups[statusLabel]) {
        groups[statusLabel].value++;
      } else if (statusLabel === "Complete") {
        groups["Done"].value++;
      } else {
        groups["To Do"].value++;
      }
    });


    return Object.entries(groups).map(([name, item]) => ({ name, ...item }));
  }, [tasksList]);

  // Revenue & Expenses chart data
  const dynamicRevenueData = React.useMemo(() => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const aggregated = months.map(m => ({ month: m, revenue: 0, expenses: 0 }));

    invoicesList.forEach((inv: any) => {
      const status = String(inv.status || "").toLowerCase();
      if (status === "paid" || status === "2") {
        const date = new Date(inv.date || inv.issueDate || inv.createdAt);
        if (!isNaN(date.getTime())) {
          const monthIdx = date.getMonth();
          aggregated[monthIdx].revenue += (inv.total || 0);
        }
      }
    });

    expensesList.forEach((exp: any) => {
      const date = new Date(exp.date || exp.createdAt);
      if (!isNaN(date.getTime())) {
        const monthIdx = date.getMonth();
        aggregated[monthIdx].expenses += (exp.amount || 0);
      }
    });

    const totalRev = aggregated.reduce((sum, item) => sum + item.revenue, 0);
    const totalExp = aggregated.reduce((sum, item) => sum + item.expenses, 0);


    return aggregated;
  }, [invoicesList, expensesList]);

  // Recent activity logs
  const dynamicRecentActivities = React.useMemo(() => {
    return activityLogsList.slice(0, 10).map((log: any, idx: number) => {
      const staffObj = log.staffid || log.staff || log.created_by;
      const userFull = staffObj?.full_name || (staffObj?.firstname ? `${staffObj.firstname} ${staffObj.lastname || ""}`.trim() : (typeof staffObj === "string" ? staffObj : "User"));
      const initials = userFull.split(" ").map((n: string) => n[0]).join("").substring(0, 2).toUpperCase() || "US";

      const logDate = new Date(log.createdAt || log.date);
      let timeStr = "";
      if (!isNaN(logDate.getTime())) {
        const diffMs = new Date().getTime() - logDate.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 60) {
          timeStr = `${Math.max(1, diffMins)} min ago`;
        } else {
          const diffHours = Math.floor(diffMins / 60);
          if (diffHours < 24) {
            timeStr = `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`;
          } else {
            timeStr = logDate.toLocaleDateString();
          }
        }
      } else {
        timeStr = "recently";
      }

      return {
        id: log._id || idx,
        user: userFull,
        action: log.description || "performed action",
        target: log.additional_data || "",
        time: timeStr,
        avatar: initials,
      };
    });
  }, [activityLogsList]);

  // Announcements list
  const dynamicAnnouncements = React.useMemo(() => {
    // Announcements are saved with `name` (subject) and an HTML `message`; admins
    // also receive client-only ones, which don't belong on the staff dashboard.
    return announcementsList.filter((a: any) => a.showtostaff !== false).slice(0, 5).map((a: any) => ({
      id: a._id || a.id,
      title: a.name || a.title,
      message: String(a.message || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim(),
      date: formatDate(a.dateadded || a.createdAt || a.date),
      author: a.showname === false
        ? ""
        : a.created_by?.firstname ? `${a.created_by.firstname} ${a.created_by.lastname || ""}`.trim() : "System Admin",
    }));
  }, [announcementsList]);

  // Tickets list
  const dynamicTickets = React.useMemo(() => {
    return [...ticketsList]
      .sort((a: any, b: any) => new Date(b.createdAt || b.date || 0).getTime() - new Date(a.createdAt || a.date || 0).getTime())
      .slice(0, 5)
      .map((tk: any) => ({
        id: tk._id || tk.id,
        subject: tk.subject,
        status: tk.status || "Open",
        priority: tk.priority?.name || tk.priority || "Medium",
        customer: tk.client?.company || tk.client?.name || "—",
        createdAt: formatDate(tk.createdAt || tk.date),
      }));
  }, [ticketsList]);

  // Reminders list
  const dynamicReminders = React.useMemo(() => {
    // "My Reminders": the API returns every reminder of the company, so keep
    // the ones set for (or, with no staff set, made by) the signed-in person.
    const me = String(user?._id || "");
    const idOf = (v: any) => String(typeof v === "object" && v ? v._id || v.id || "" : v || "");
    const mine = me ? remindersRes.filter((r: any) => (r.staff ? idOf(r.staff) === me : idOf(r.creator) === me)) : remindersRes;
    return mine.map((r: any) => ({
      id: r._id || r.id,
      title: r.description || r.title,
      date: formatDate(r.date),
      isNotified: r.isnotified || false,
      description: r.description,
    }));
  }, [remindersRes, user?._id]);

  const dynamicQuotationsToShow = React.useMemo(() => {
    return quotationsList
      .slice(0, 5)
      .map((q: any) => ({
        id: q._id || q.id,
        number: q.number,
        client: q.client?.company || q.client?.name || "—",
        date: formatDate(q.date || q.createdAt),
        total: formatAmount(q.total || 0),
        status: q.status || "Draft"
      }));
  }, [quotationsList, formatAmount]);

  const dynamicTasksToShow = React.useMemo(() => {
    return [...tasksList]
      .filter((t: any) => {
        const s = getTaskStatusLabel(t.status);
        return s !== "Done" && s !== "Complete" && Number(t.status) !== 5;
      })
      .sort((a: any, b: any) => new Date(b.createdAt || b.startdate || b.startDate || 0).getTime() - new Date(a.createdAt || a.startdate || a.startDate || 0).getTime())
      .slice(0, 6)
      .map((t: any) => ({
        id: t._id || t.id,
        title: t.name || t.title,
        status: getTaskStatusLabel(t.status),
        startDate: formatDate(t.startdate || t.startDate || t.createdAt),
        tags: t.tags || [],
        priority: getTaskPriorityLabel(t.priority),
      }));
  }, [tasksList]);

  const dynamicProjectsToShow = React.useMemo(() => {
    return projectsList.map((p: any) => ({
      id: p._id || p.id,
      name: p.name,
      status: getProjectStatusLabel(p.status),
      startDate: formatDate(p.start_date || p.startDate || p.createdAt),
      progress: p.progress || 0,
    }));
  }, [projectsList]);

  const startTour = () => {
    const isVisible = (sel: string) => {
      const el = document.querySelector(sel) as HTMLElement | null;
      return !!el && el.getClientRects().length > 0;
    };
    // Steps whose target isn't on screen (hidden by role/module permissions,
    // collapsed mobile sidebar, etc.) are dropped instead of floating mid-page.
    // #tour-settings only exists after the Setup flip, so it's gated on #tour-setup.
    const allSteps: any[] = [
        {
          element: '#tour-header',
          popover: {
            title: 'Welcome to the Dashboard Tour!',
            description: 'This is the CRM Dashboard. Here you can see a high-level overview of everything happening in your business.',
            side: "bottom",
            align: 'start'
          }
        },
        {
          element: '#tour-topnav',
          popover: {
            title: 'Top Navigation Bar',
            description: 'Use the top bar to search globally, toggle themes, view notifications, and manage your profile settings.',
            side: "bottom",
            align: 'center'
          }
        },
        {
          element: '#tour-sidebar',
          popover: {
            title: 'Main Navigation',
            description: 'Use this sidebar to navigate through your Customers, Sales, Projects, Support, and Settings.',
            side: "right",
            align: 'start'
          }
        },
        {
          element: '#tour-stats',
          popover: {
            title: 'Key Statistics',
            description: 'These metric cards give you an instant read on Invoices, Leads, Projects, and Tasks progress. Click any card to jump directly to that module.',
            side: "bottom",
            align: 'start'
          }
        },
        {
          element: '#tour-overview',
          popover: {
            title: 'Financial & Sales Overview',
            description: 'A detailed breakdown of all your Estimates, Invoices, and Proposals by their current status.',
            side: "bottom",
            align: 'start'
          }
        },
        {
          element: '#tour-todo',
          popover: {
            title: 'Personal To-Do List',
            description: 'Your personal quick task manager. Add, complete, and track small reminders here without creating full tasks.',
            side: "left",
            align: 'start'
          }
        },
        {
          element: '#tour-charts',
          popover: {
            title: 'Interactive Visualizations',
            description: 'Scroll down to explore interactive charts, revenue timelines, leads distribution, and your activity logs!',
            side: "top",
            align: 'center'
          }
        },
        {
          element: '#tour-setup',
          popover: {
            title: 'Setup Configuration',
            description: 'This is the Setup menu. Open it to find Settings and the other administrative tools for configuring your CRM.',
            side: "right",
            align: 'start'
          }
        }
    ];
    const steps = allSteps.filter((s) => isVisible(s.element));
    if (steps.length === 0) return;
    // Dashboard steps first, then the tour continues module by module
    // (see TourContinuation / tourSequence).
    beginFullTour();
    const driverObj: Driver = driver({
      ...tourDriverConfig(),
      doneBtnText: 'Next module →',
      steps,
      onDestroyStarted: () => chainDriver(driverObj, navigate)(),
    });
    driverObj.drive();
  };

  useAutoTour("/admin/dashboard", startTour);

  // Widgets: drag anywhere, show / hide, width, reset (saved per person on the server).
  const { layout: dashLayout, update: updateDashLayout, reset: resetDashLayout } = useDashboardLayout();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [editingWidgets, setEditingWidgets] = useState(false);
  const renderWidgets = (list: (DashboardWidget & { show: boolean })[]) => {
    const widgets = list.filter((w) => w.show);
    return (
      <>
        {optionsOpen && (
          <DashboardOptionsPanel
            widgets={widgets}
            layout={dashLayout}
            onChange={updateDashLayout}
            onReset={resetDashLayout}
            editing={editingWidgets}
            onEditing={setEditingWidgets}
          />
        )}
        <WidgetBoard widgets={widgets} layout={dashLayout} onChange={updateDashLayout} editing={editingWidgets} />
      </>
    );
  };

  const showSkeleton = useMinimumLoading(isLoading);

  if (isExpired) {
    return (
      <DashboardLayout hideSidebar={showExpiredPopup}>
        <div className="relative">
          <AdminDashboardSkeleton />
          {showExpiredPopup && <PlanExpiredModal plan={user?.tenant?.plan_id} />}
        </div>
      </DashboardLayout>
    );
  }

  if (showSkeleton) return <DashboardLayout><AdminDashboardSkeleton /></DashboardLayout>;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between" id="tour-header">
          <div>
            <h1 className="text-2xl font-bold">{tr("Dashboard")}</h1>
            <p className="text-muted-foreground">{tr("Welcome back,")} {user?.firstname || "User"}{tr(". Here's what's happening.")}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <DashboardOptionsButton open={optionsOpen} onToggle={() => setOptionsOpen((v) => !v)} />
            <Button onClick={startTour} className="gap-2 rounded-xl shadow-lg shadow-primary/20 bg-primary font-bold uppercase tracking-widest text-[10px]">
              <Megaphone className="h-4 w-4" />
              {tr("Start Demo Tour")}
            </Button>
          </div>
        </div>

        {renderWidgets([
          { id: "stats", label: "Quick Statistics", defaultSize: "full", show: !!(true), node: (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="tour-stats">
          {statCards.map((s) => (
            <Card
              key={s.label}
              role={s.link ? "button" : undefined}
              tabIndex={s.link ? 0 : undefined}
              onClick={() => s.link && navigate(s.link)}
              onKeyDown={(e) => {
                if (s.link && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  navigate(s.link);
                }
              }}
              className={cn(
                "relative overflow-hidden transition-all duration-200 border-border/70 select-none",
                s.link && "cursor-pointer hover:shadow-md hover:border-primary/50 hover:-translate-y-0.5 active:scale-[0.99] group bg-card hover:bg-muted/20"
              )}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-muted-foreground font-medium group-hover:text-foreground transition-colors">
                    {s.label}
                  </span>
                  <div className="flex items-center gap-1">
                    <s.icon className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    {s.link && (
                      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-200" />
                    )}
                  </div>
                </div>
                <div className="flex items-baseline justify-between">
                  <div className="text-2xl font-bold tracking-tight">{s.value}</div>
                  {s.link && (
                    <span className="text-[11px] font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center gap-0.5">
                      {tr("View all")}
                    </span>
                  )}
                </div>
                <Progress value={s.progress} className="h-1.5 mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
          ) },
          { id: "team_activity", label: "Team Activity", defaultSize: "full", show: !isExpired && canView("Dashboard Team Activity"), node: <TeamActivityCard /> },
          { id: "overview", label: "Sales Overview", defaultSize: "twothird", show: !!((isModuleEnabled("finance") && canView("Invoices")) ||
            (isModuleEnabled("estimates") && canView("Estimates")) ||
            (isModuleEnabled("proposals") && canView("Proposals")) ||
            (isModuleEnabled("sales") && canView("Quotations"))), node: (
              <Card id="tour-overview">
                <CardContent className="p-5">
                  <div className={cn(
                    "grid grid-cols-1 gap-6 divide-y md:divide-y-0 md:divide-x divide-border",
                    [
                      isModuleEnabled("finance") && canView("Invoices"),
                      isModuleEnabled("estimates") && canView("Estimates"),
                      isModuleEnabled("proposals") && canView("Proposals"),
                      isModuleEnabled("sales") && canView("Quotations")
                    ].filter(Boolean).length >= 4
                      ? "md:grid-cols-4"
                      : [
                        isModuleEnabled("finance") && canView("Invoices"),
                        isModuleEnabled("estimates") && canView("Estimates"),
                        isModuleEnabled("proposals") && canView("Proposals"),
                        isModuleEnabled("sales") && canView("Quotations")
                      ].filter(Boolean).length === 3
                        ? "md:grid-cols-3"
                        : [
                          isModuleEnabled("finance") && canView("Invoices"),
                          isModuleEnabled("estimates") && canView("Estimates"),
                          isModuleEnabled("proposals") && canView("Proposals"),
                          isModuleEnabled("sales") && canView("Quotations")
                        ].filter(Boolean).length === 2
                          ? "md:grid-cols-2"
                          : ""
                  )}>
                    {isModuleEnabled("finance") && canView("Invoices") && (
                      <OverviewSection
                        title="Invoice overview"
                        icon={FileText}
                        items={invoiceItems}
                      />
                    )}
                    {isModuleEnabled("estimates") && canView("Estimates") && (
                      <div className={isModuleEnabled("finance") && canView("Invoices") ? "pt-4 md:pt-0 md:pl-6" : ""}>
                        <OverviewSection
                          title="Estimate overview"
                          icon={ClipboardList}
                          items={estimateItems}
                        />
                      </div>
                    )}
                    {isModuleEnabled("proposals") && canView("Proposals") && (
                      <div className={(isModuleEnabled("finance") && canView("Invoices")) || (isModuleEnabled("estimates") && canView("Estimates")) ? "pt-4 md:pt-0 md:pl-6" : ""}>
                        <OverviewSection
                          title="Proposal overview"
                          icon={FileText}
                          items={proposalItems}
                        />
                      </div>
                    )}
                    {isModuleEnabled("sales") && canView("Quotations") && (
                      <div className={(isModuleEnabled("finance") && canView("Invoices")) || (isModuleEnabled("estimates") && canView("Estimates")) || (isModuleEnabled("proposals") && canView("Proposals")) ? "pt-4 md:pt-0 md:pl-6" : ""}>
                        <OverviewSection
                          title="Quotation overview"
                          icon={FileBarChart}
                          items={quotationItems}
                        />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
          ) },
          { id: "todo", label: "My To Do Items", defaultSize: "third", show: !!(true), node: (
          <Card id="tour-todo">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  {tr("My To Do Items")}
                </CardTitle>
                <Button variant="link" size="sm" className="text-xs h-auto p-0" onClick={handleNewTodo}>{tr("New To Do")}</Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-1">
              <div className="space-y-1">
                <p className="text-xs font-medium text-yellow-600 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> {tr("Latest to do's")}
                </p>
                {activeTodos.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{tr("No todos found")}</p>
                ) : (
                  activeTodos.map((t: any) => (
                    <div key={t._id || t.id} className="flex items-center gap-2 py-1">
                      <Checkbox checked={t.finished !== undefined ? t.finished : t.completed} onCheckedChange={() => toggleTodo(t._id || t.id)} className="h-3.5 w-3.5" />
                      <span className="text-xs truncate">{t.description || t.title}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-1 pt-2">
                <p className="text-xs font-medium text-green-600 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" /> {tr("Latest finished to do's")}
                </p>
                {completedTodos.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{tr("No finished todos found")}</p>
                ) : (
                  completedTodos.map((t: any) => (
                    <div key={t._id || t.id} className="flex items-center gap-2 py-1">
                      <Checkbox checked={t.finished !== undefined ? t.finished : t.completed} onCheckedChange={() => toggleTodo(t._id || t.id)} className="h-3.5 w-3.5" />
                      <span className="text-xs text-muted-foreground line-through truncate">{t.description || t.title}</span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
          ) },
          { id: "invoice_summary", label: "Invoice Summary", defaultSize: "full", show: !!(isModuleEnabled("finance") && canView("Invoices")), node: (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-l-4 border-l-yellow-500">
              <CardContent className="p-4">
                <p className="text-sm text-yellow-600 font-medium flex items-center gap-1">{tr("Unpaid Invoices (Full Total)")} <InfoHint text="Full total of every invoice not fully paid yet, before any part payments are taken off." /></p>
                <p className="text-xl font-bold">{formatAmount(outstandingInvoicesTotal)}</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-destructive">
              <CardContent className="p-4">
                <p className="text-sm text-destructive font-medium">{tr("Past Due Invoices")}</p>
                <p className="text-xl font-bold">{formatAmount(overdueInvoicesTotal)}</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-green-500">
              <CardContent className="p-4">
                <p className="text-sm text-green-600 font-medium flex items-center gap-1">{tr("Fully Paid Invoices (Total)")} <InfoHint text="Total of the invoices marked Paid. Part payments on other invoices are not in this number." /></p>
                <p className="text-xl font-bold">{formatAmount(paidInvoicesTotal)}</p>
              </CardContent>
            </Card>
          </div>
          ) },
          { id: "payment_summary", label: "Payment Summary", defaultSize: "full", show: !!(isModuleEnabled("finance") && canView("Invoices")), node: (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" data-testid="payment-summary">
            {[
              { label: "Money Still Owed", hint: "What customers still have to pay: invoice totals minus the payments already received.", data: paymentSummary?.outstanding, unit: "invoice", border: "border-l-yellow-500", text: "text-yellow-600" },
              { label: "Past Due Payment", hint: "Money still owed on invoices whose due date has passed.", data: paymentSummary?.pastDue, unit: "invoice", border: "border-l-destructive", text: "text-destructive" },
              { label: "Payments Received", hint: "Every payment received, including part payments on invoices that are not fully paid yet.", data: paymentSummary?.paid, unit: "payment", border: "border-l-green-500", text: "text-green-600" },
            ].map(({ label, hint, data, unit, border, text }) => {
              const count = Number(data?.count) || 0;
              return (
                <Card key={label} className={cn("border-l-4", border)}>
                  <CardContent className="p-4">
                    <p className={cn("text-sm font-medium flex items-center gap-1", text)}>{tr(label)} <InfoHint text={hint} /></p>
                    <p className="text-xl font-bold">{formatAmount(Number(data?.amount) || 0)}</p>
                    <p className="text-xs text-muted-foreground">{count} {unit}{count === 1 ? "" : "s"}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          ) },
          { id: "my_work", label: "My Work (Tasks, Projects, Tickets)", defaultSize: "twothird", show: !!(true), node: (
          <Card id="tour-charts">
            <CardContent className="p-0">
              <Tabs defaultValue={isModuleEnabled("tasks") ? "tasks" : isModuleEnabled("projects") ? "projects" : isModuleEnabled("support") ? "tickets" : isModuleEnabled("announcements") ? "announcements" : isModuleEnabled("sales") ? "quotations" : "reminders"}>
                <TabsList className="w-full justify-start rounded-none border-b bg-transparent h-auto p-0 flex-wrap">
                  {isModuleEnabled("tasks") && (
                    <TabsTrigger value="tasks" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent gap-1.5 text-xs">
                      <ListTodo className="h-3.5 w-3.5" /> {tr("My Tasks")}
                    </TabsTrigger>
                  )}
                  {isModuleEnabled("projects") && (
                    <TabsTrigger value="projects" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent gap-1.5 text-xs">
                      <FolderKanban className="h-3.5 w-3.5" /> {tr("My Projects")}
                    </TabsTrigger>
                  )}
                  <TabsTrigger value="reminders" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent gap-1.5 text-xs">
                    <Clock className="h-3.5 w-3.5" /> {tr("My Reminders")}
                  </TabsTrigger>
                  {isModuleEnabled("support") && (
                    <TabsTrigger value="tickets" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent gap-1.5 text-xs">
                      <Bell className="h-3.5 w-3.5" /> {tr("Tickets")}
                    </TabsTrigger>
                  )}
                  {isModuleEnabled("announcements") && (
                    <TabsTrigger value="announcements" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent gap-1.5 text-xs">
                      <Megaphone className="h-3.5 w-3.5" /> {tr("Announcements")}
                    </TabsTrigger>
                  )}
                  {isModuleEnabled("sales") && (
                    <TabsTrigger value="quotations" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent gap-1.5 text-xs">
                      <FileBarChart className="h-3.5 w-3.5" /> {tr("Recent Quotations")}
                    </TabsTrigger>
                  )}
                </TabsList>

                <div className="p-4">
                  {isModuleEnabled("tasks") && (
                    <TabsContent value="tasks" className="m-0">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>#</TableHead>
                              <TableHead>{tr("Name")}</TableHead>
                              <TableHead>{tr("Status")}</TableHead>
                              <TableHead className="hidden sm:table-cell">{tr("Start Date")}</TableHead>
                              <TableHead className="hidden md:table-cell">{tr("Tags")}</TableHead>
                              <TableHead>{tr("Priority")}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dynamicTasksToShow.map((t, i) => (
                              <TableRow key={t.id}>
                                <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                                <TableCell className="font-medium">{t.title}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={t.status === "In Progress" ? "bg-primary/10 text-primary border-primary/20" : "bg-muted text-muted-foreground"}>
                                    {t.status}
                                  </Badge>
                                </TableCell>
                                <TableCell className="hidden sm:table-cell text-muted-foreground">{t.startDate || "-"}</TableCell>
                                <TableCell className="hidden md:table-cell">
                                  <div className="flex gap-1">
                                    {t.tags?.map((tag: string) => (
                                      <Badge key={tag} variant="secondary" className="text-[10px] px-1.5 py-0">{tag}</Badge>
                                    ))}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={
                                    t.priority === "High" || t.priority === "Urgent" ? "bg-destructive/10 text-destructive border-destructive/20" :
                                      t.priority === "Medium" ? "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400" :
                                        "bg-muted text-muted-foreground"
                                  }>
                                    {t.priority}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            ))}
                            {dynamicTasksToShow.length === 0 && <TableEmpty colSpan={6}>{tr("No entries found")}</TableEmpty>}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>
                  )}

                  {isModuleEnabled("projects") && (
                    <TabsContent value="projects" className="m-0">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>#</TableHead>
                              <TableHead>{tr("Name")}</TableHead>
                              <TableHead>{tr("Status")}</TableHead>
                              <TableHead className="hidden sm:table-cell">{tr("Start Date")}</TableHead>
                              <TableHead>{tr("Progress")}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dynamicProjectsToShow.map((p, i) => (
                              <TableRow key={p.id}>
                                <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                                <TableCell className="font-medium">{p.name}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={
                                    p.status === "Active" || p.status === "In Progress" ? "bg-primary/10 text-primary border-primary/20" :
                                      p.status === "Completed" || p.status === "Finished" ? "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400" :
                                        "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400"
                                  }>
                                    {p.status}
                                  </Badge>
                                </TableCell>
                                <TableCell className="hidden sm:table-cell text-muted-foreground">{p.startDate}</TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <Progress value={p.progress} className="w-16 h-1.5" />
                                    <span className="text-xs text-muted-foreground">{p.progress}%</span>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>
                  )}

                  <TabsContent value="reminders" className="m-0">
                    <div className="space-y-3">
                      {dynamicReminders.map(r => (
                        <div key={r.id} className="flex items-center gap-3 py-2 border-b last:border-0">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                          <div className="flex-1">
                            <p className="text-sm font-medium">{r.title}</p>
                            {r.description && <p className="text-xs text-muted-foreground break-words"><Linkify text={r.description} /></p>}
                          </div>
                          <span className="text-xs text-muted-foreground">{r.date}</span>
                        </div>
                      ))}
                    </div>
                  </TabsContent>

                  {isModuleEnabled("support") && (
                    <TabsContent value="tickets" className="m-0">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{tr("Subject")}</TableHead>
                              <TableHead>{tr("Status")}</TableHead>
                              <TableHead>{tr("Priority")}</TableHead>
                              <TableHead className="hidden sm:table-cell">{tr("Customer")}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dynamicTickets.map(tk => (
                              <TableRow key={tk.id}>
                                <TableCell className="font-medium">{tk.subject}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={
                                    tk.status === "Open" ? "bg-primary/10 text-primary border-primary/20" :
                                      tk.status === "In Progress" ? "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400" :
                                        "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400"
                                  }>
                                    {tk.status}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={
                                    tk.priority === "High" || tk.priority === "Urgent" ? "bg-destructive/10 text-destructive border-destructive/20" :
                                      tk.priority === "Medium" ? "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400" :
                                        "bg-muted text-muted-foreground"
                                  }>
                                    {tk.priority}
                                  </Badge>
                                </TableCell>
                                <TableCell className="hidden sm:table-cell text-muted-foreground">{tk.customer}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>
                  )}

                  {isModuleEnabled("announcements") && (
                    <TabsContent value="announcements" className="m-0">
                      <div className="space-y-3">
                        {dynamicAnnouncements.map(a => (
                          <div key={a.id} className="py-2 border-b last:border-0">
                            <div className="flex items-center justify-between">
                              <p className="text-sm font-medium">{a.title}</p>
                              <span className="text-xs text-muted-foreground">{a.date}</span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">{a.message}</p>
                            {a.author && <p className="text-xs text-primary mt-1">— {a.author}</p>}
                          </div>
                        ))}
                      </div>
                    </TabsContent>
                  )}

                  {isModuleEnabled("sales") && (
                    <TabsContent value="quotations" className="m-0">
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>#</TableHead>
                              <TableHead>{tr("Client")}</TableHead>
                              <TableHead>{tr("Date")}</TableHead>
                              <TableHead>{tr("Amount")}</TableHead>
                              <TableHead>{tr("Status")}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {dynamicQuotationsToShow.map((q) => (
                              <TableRow key={q.id}>
                                <TableCell className="text-muted-foreground">{q.number}</TableCell>
                                <TableCell className="font-medium">{q.client}</TableCell>
                                <TableCell className="text-muted-foreground">{q.date}</TableCell>
                                <TableCell className="font-medium">{q.total}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={
                                    q.status.toLowerCase() === "accepted" ? "bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400" :
                                      q.status.toLowerCase() === "rejected" ? "bg-destructive/10 text-destructive border-destructive/20" :
                                        q.status.toLowerCase() === "sent" ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400" :
                                          q.status.toLowerCase() === "pending" ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400" :
                                            "bg-muted text-muted-foreground"
                                  }>
                                    <span className="capitalize">{q.status}</span>
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            ))}
                            {dynamicQuotationsToShow.length === 0 && <TableEmpty colSpan={5}>{tr("No quotations found")}</TableEmpty>}
                          </TableBody>
                        </Table>
                      </div>
                    </TabsContent>
                  )}
                </div>
              </Tabs>
            </CardContent>
          </Card>
          ) },
          { id: "calendar", label: "Calendar", defaultSize: "half", show: !!(isModuleEnabled("calendar") && canView("Calendar")), node: <DashboardCalendar basePath={basePath} /> },
          { id: "leads_chart", label: "Leads Chart", defaultSize: "third", show: !!(isModuleEnabled("leads")), node: (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    {tr("Leads Overview")}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {leadsChartData.map(l => (
                      <div key={l.name} className="flex items-center gap-1.5 text-xs">
                        <div className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: l.fill }} />
                        <span className="text-muted-foreground">{l.name}</span>
                      </div>
                    ))}
                  </div>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={leadsChartData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={2} dataKey="value">
                          {leadsChartData.map((entry, i) => (
                            <Cell key={i} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
          ) },
          { id: "projects_chart", label: "Projects Chart", defaultSize: "third", show: !!(isModuleEnabled("projects")), node: (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <FolderKanban className="h-4 w-4 text-muted-foreground" />
                    {tr("Statistics by Project Status")}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {projectStatusChartData.map(s => (
                      <div key={s.name} className="flex items-center gap-1.5 text-xs">
                        <div className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: s.fill }} />
                        <span className="text-muted-foreground">{s.name}</span>
                      </div>
                    ))}
                  </div>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={projectStatusChartData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={2} dataKey="value">
                          {projectStatusChartData.map((entry, i) => (
                            <Cell key={i} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
          ) },
          { id: "revenue_chart", label: "Revenue & Expenses", defaultSize: "twothird", show: !!(isModuleEnabled("finance") || isModuleEnabled("expenses")), node: (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{tr("Revenue & Expenses")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  {dynamicRevenueData.some((d: any) => d.revenue > 0 || d.expenses > 0) ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dynamicRevenueData}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="month" className="text-xs" tick={{ fill: "hsl(215, 16%, 47%)" }} />
                        <YAxis className="text-xs" tick={{ fill: "hsl(215, 16%, 47%)" }} tickFormatter={(v) => `${symbol}${v / 1000}k`} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "hsl(var(--card))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "8px",
                          }}
                          formatter={(value: number) => [formatAmount(value, 0), undefined]}
                        />
                        <Area type="monotone" dataKey="revenue" stroke="hsl(213, 44%, 25%)" fill="hsl(213, 44%, 25%)" fillOpacity={0.15} strokeWidth={2} />
                        <Area type="monotone" dataKey="expenses" stroke="hsl(215, 16%, 47%)" fill="hsl(215, 16%, 47%)" fillOpacity={0.08} strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-4">
                      <FileBarChart className="h-10 w-10 text-muted-foreground/40 mb-2" />
                      <p className="text-sm font-medium text-muted-foreground">{tr("No financial activity recorded yet")}</p>
                      <p className="text-xs text-muted-foreground/75 mt-0.5">{tr("Recorded paid invoices and expenses will appear here monthly.")}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ) },
          { id: "tasks_chart", label: "Task Progress", defaultSize: "third", show: !!(isModuleEnabled("tasks")), node: (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{tr("Task Progress")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={taskProgressChartData} cx="50%" cy="45%" innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
                        {taskProgressChartData.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Legend verticalAlign="bottom" />
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          ) },
          { id: "recent_activity", label: "Latest Activity", defaultSize: "full", show: !!(isModuleEnabled("utility") && canView("Activity Log")), node: (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{tr("Recent Activity")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {dynamicRecentActivities.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 py-2 border-b last:border-0">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">{a.avatar}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm">
                        <span className="font-medium">{a.user}</span>{" "}
                        <span className="text-muted-foreground">{a.action}</span>{" "}
                        <span className="font-medium">{a.target}</span>
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{a.time}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          ) },
        ])}
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
