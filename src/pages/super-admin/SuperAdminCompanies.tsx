import React, { useEffect, useState } from "react";
import {
  Building2, Plus, Search, Activity, Ban, PlayCircle,
  Package, CheckCircle2, XCircle, Settings, Clock,
  AlertTriangle, X, Mail, Lock, Eye, EyeOff, Edit, Bell, Globe, RefreshCw, Phone, Link2, Copy, Server, KeyRound
} from "lucide-react";
import AgentApiDialog from "./AgentApiDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient as api } from "@/api/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { SuperAdminTablePageSkeleton } from "@/components/ui/page-skeleton";
import { useInvalidateSa, useSaPlans, useSaSkeleton, useSaTenantPage } from "@/lib/superAdminQueries";
import { TableContainer, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TablePagination, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/components/ui/table";
import { getDaysLeft, getExpiryDate, isLifetimePlan, planPriceLabel, graceDaysLeft } from "@/lib/tenantExpiry";
import { clampPhone10, phone10Error } from "@/lib/validation";
import {
  SeparateServerPanel, RemoteFields, EMPTY_REMOTE_FORM, warnRemoteSync, serverHost,
  type RemoteInfo, type RemoteForm,
} from "./SeparateServerPanel";

interface SaasPlan {
  _id: string;
  name: string;
  price: number;
  billing_cycle?: "monthly" | "yearly" | "lifetime";
  trial_days?: number;
  banner_warning_days?: number;
  active?: boolean;
}

interface Owner {
  _id: string;
  phonenumber?: string;
  firstname: string;
  lastname: string;
  email: string;
}

interface Tenant {
  _id: string;
  company_name: string;
  subdomain?: string;
  custom_domains?: string[];
  login_code?: string;
  plan_id: SaasPlan | null;
  owner_id: Owner | null;
  status: "active" | "inactive" | "trial" | "expired";
  // Status by date from the backend (an ended Active/Trial company = "expired").
  effective_status?: "active" | "inactive" | "trial" | "expired";
  trial_ends_at?: string;
  billing_cycle_start?: string;
  billing_cycle_end?: string;
  enabled_features?: string[];
  // Restricted add-ons this company can't have on this server (backend .env).
  locked_features?: string[];
  // Set when the company runs on its own CRM server (SeparateServerPanel.tsx).
  remote?: RemoteInfo | null;
  createdAt: string;
}

// Optional add-ons enabled per company — must match
// Backend/src/config/tenantFeatures.js.
const TENANT_FEATURES: { key: string; label: string; hint: string }[] = [
  { key: "whatsapp_leads", label: "WhatsApp lead capture", hint: "Incoming WhatsApp enquiries auto-create leads" },
  { key: "marketing_spend", label: "Marketing spend / Meta Ads", hint: "Daily burning amount, cost per lead, Meta ad account sync" },
  { key: "patient_conversion", label: "Patient conversion & treatment", hint: "Convert with treatment + amount, treatment totals" },
  { key: "lead_followups", label: "Follow-up reminders dashboard", hint: "Today / overdue / upcoming follow-ups on Leads" },
  { key: "face_attendance", label: "HRMS Face Attendance (BOT Lens)", hint: "Face kiosk punch in/out + selfie face check for enrolled staff" },
  { key: "quotation_approval", label: "Quotation approval", hint: "Makers request approval; staff with Quotations > Approve sign off before sending" },
  { key: "purchase_orders", label: "Purchase Orders", hint: "Purchase/Sales POs, price master, margin rules with approver Yes/No, PO PDF on WhatsApp" },
  { key: "voice_agent", label: "AI Voice Agent", hint: "Appointment booking by voice (Gujarati/Hindi/English); adds Setup > Settings > AI Voice Agent" },
  { key: "shopify_integration", label: "Shopify integration", hint: "Company connects its own Shopify store (Setup > Settings > Connected Apps); orders show in Online Orders" },
];

const STATUS_CONFIG = {
  active:   { label: "Active",   icon: CheckCircle2, cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  inactive: { label: "Suspended", icon: XCircle,     cls: "bg-red-50 text-red-700 border-red-200" },
  trial:    { label: "Trial",    icon: Clock,        cls: "bg-blue-50 text-blue-700 border-blue-200" },
  expired:  { label: "Expired",  icon: AlertTriangle, cls: "bg-orange-50 text-orange-700 border-orange-200" },
};

const DEFAULT_CREATE = { company_name: "", email: "", phonenumber: "", password: "", plan_id: "", custom_domains: "" };
const DEFAULT_MANAGE = { company_name: "", email: "", phonenumber: "", password: "", plan_id: "", status: "trial" as Tenant["status"], custom_domains: "", login_code: "", enabled_features: [] as string[] };

// A company's own login link on the shared domain: its logo, name and favicon
// show on the login page (see src/lib/brand.ts). Built from the address this
// super admin panel is open on, so it matches the server it was copied from.
const companyLoginLink = (code: string) => `${window.location.origin}/admin/login?company=${encodeURIComponent(code)}`;

// Suggested code from the company name: "City Smile Pvt Ltd" -> "city-smile-pvt-ltd".
const suggestLoginCode = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

const copyLoginLink = async (code: string) => {
  const link = companyLoginLink(code);
  try {
    await navigator.clipboard.writeText(link);
    toast.success("Login link copied", { description: link });
  } catch {
    window.prompt("Copy this login link:", link);
  }
};

type FieldErrors = { email?: string; phone?: string; password?: string };

const MIN_PASSWORD = 8;
// Empty is allowed only where the field is optional (Edit: blank keeps the current password).
const passwordError = (value: string, required: boolean) => {
  if (!value) return required ? "Password is required" : "";
  return value.length < MIN_PASSWORD ? `Password must be at least ${MIN_PASSWORD} characters` : "";
};
// Backend account rules answer 400 { message, field: "email" | "phone" }.
const fieldErrorFrom = (error: any): FieldErrors | null => {
  const field = error?.response?.data?.field;
  return field === "email" || field === "phone" ? { [field]: error.message } : null;
};

const parseDomains = (value: string) =>
  value.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);

const DEFAULT_COUNTS = { active: 0, inactive: 0, trial: 0, expired: 0 };

export default function SuperAdminCompanies() {
  const [agentApiOpen, setAgentApiOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Server-side pagination — mirrors the pattern used in Estimates.tsx.
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(25);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [createForm, setCreateForm] = useState(DEFAULT_CREATE);
  const [manageForm, setManageForm] = useState(DEFAULT_MANAGE);
  const [showPassword, setShowPassword] = useState(false);
  const [createErrors, setCreateErrors] = useState<FieldErrors>({});
  const [manageErrors, setManageErrors] = useState<FieldErrors>({});
  // Add Customer: "Runs on its own server" + that server's details.
  const [createSeparate, setCreateSeparate] = useState(false);
  const [createRemote, setCreateRemote] = useState<RemoteForm>(EMPTY_REMOTE_FORM);
  const [createBusy, setCreateBusy] = useState(false);

  // Debounce the search box the same way Estimates.tsx does (350ms) so we
  // don't fire a request on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Jump back to page 1 whenever the search or status filter changes so we
  // never end up requesting a page that no longer exists for the new filter.
  useEffect(() => { setCurrentPage(1); }, [debouncedSearch, statusFilter]);

  // Cached server-side pages (lib/superAdminQueries.ts). The previous rows
  // stay on screen while a new page/search/status loads, and the full-page
  // skeleton shows only on the very first load.
  const pageQuery = useSaTenantPage({
    page: currentPage,
    limit: itemsPerPage,
    search: debouncedSearch || undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
  });
  const plansQuery = useSaPlans();
  const plans = (plansQuery.data || []) as SaasPlan[];
  const invalidateSa = useInvalidateSa();
  const res: any = pageQuery.data;
  // Defensive fallback: the api client can swallow an error into [].
  const tenants: Tenant[] = Array.isArray(res) ? res : res?.data || [];
  const total: number = Array.isArray(res) ? res.length : res?.total || 0;
  const pages: number = Array.isArray(res) ? 1 : res?.pages || 1;
  const counts: typeof DEFAULT_COUNTS = (!Array.isArray(res) && res?.counts) || DEFAULT_COUNTS;
  const fetchData = () => invalidateSa();

  // The last row of a later page changed status out of the filter — step
  // back a page instead of showing an empty table with no pager.
  useEffect(() => {
    if (!pageQuery.isPlaceholderData && res && !Array.isArray(res) && (res.data || []).length === 0 && currentPage > 1) {
      setCurrentPage((p) => p - 1);
    }
  }, [res, currentPage, pageQuery.isPlaceholderData]);

  useEffect(() => {
    if (pageQuery.error) toast.error((pageQuery.error as Error).message || "Failed to load data");
  }, [pageQuery.error]);

  // Company on its own server: check the connection first, so a wrong URL or
  // secret never leaves a half-made customer; then create it and connect it.
  // Its plan, status and dates are read from that server (nothing changes there).
  const handleCreateSeparate = async () => {
    setCreateBusy(true);
    try {
      const check = await api.post("/super-admin/remote/check", createRemote);
      const found = check.remote || {};
      const created = await api.post("/super-admin/tenants", {
        company_name: createForm.company_name.trim() || found.company_name,
        status: "trial",
      });
      try {
        await api.put(`/super-admin/tenants/${created._id}/remote`, createRemote);
      } catch (error: any) {
        toast.error(`Customer added, but not connected: ${error.message}`, { description: "Open Edit → Separate server to connect it.", duration: 12000 });
        setIsCreateOpen(false);
        fetchData();
        return;
      }
      toast.success(`Customer added and connected to ${serverHost(createRemote.url)}`, {
        description: `"${found.company_name}" there · status ${found.status} · plan ${found.plan || "none"}`,
        duration: 10000,
      });
      setIsCreateOpen(false);
      setCreateForm(DEFAULT_CREATE);
      setCreateRemote(EMPTY_REMOTE_FORM);
      setCreateSeparate(false);
      fetchData();
    } catch (error: any) {
      toast.error(error.message || "Could not connect to that server");
    } finally {
      setCreateBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createSeparate) return handleCreateSeparate();
    const phoneErr = phone10Error(createForm.phonenumber);
    const passwordErr = passwordError(createForm.password, true);
    setCreateErrors({ phone: phoneErr || undefined, password: passwordErr || undefined });
    if (phoneErr || passwordErr) return;
    try {
      await api.post("/super-admin/tenants", {
        ...createForm,
        custom_domains: parseDomains(createForm.custom_domains),
      });
      toast.success("Customer created successfully");
      setIsCreateOpen(false);
      setCreateForm(DEFAULT_CREATE);
      fetchData();
    } catch (error: any) {
      const fieldErr = fieldErrorFrom(error);
      if (fieldErr) setCreateErrors(fieldErr);
      toast.error(error.message || "Failed to create customer");
    }
  };

  const handleManageSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;
    // A company without an owner can be edited without owner details; the
    // mobile is required only for an existing owner or a new one being added.
    const ownerDetailsNeeded = !!selectedTenant.owner_id || !!manageForm.email || !!manageForm.password;
    const phoneErr = phone10Error(manageForm.phonenumber, ownerDetailsNeeded);
    const passwordErr = passwordError(manageForm.password, false);
    setManageErrors({ phone: phoneErr || undefined, password: passwordErr || undefined });
    if (phoneErr || passwordErr) return;
    try {
      const updated = await api.put(`/super-admin/tenants/${selectedTenant._id}`, {
        ...manageForm,
        custom_domains: parseDomains(manageForm.custom_domains),
      });
      if (!warnRemoteSync(updated, selectedTenant.company_name)) {
        toast.success(updated?.remote_sync?.ok ? `Updated here and on ${serverHost(selectedTenant.remote?.url)}` : "Updated successfully");
      }
      setIsManageOpen(false);
      fetchData();
    } catch (error: any) {
      const fieldErr = fieldErrorFrom(error);
      if (fieldErr) setManageErrors(fieldErr);
      toast.error(error.message || "Failed to update");
    }
  };

  const handleRenew = async (tenant: Tenant) => {
    if (!window.confirm(`Renew "${tenant.company_name}"'s plan starting today?`)) return;
    try {
      const updated = await api.put(`/super-admin/tenants/${tenant._id}/renew`);
      const newExpiry = updated?.billing_cycle_end ? format(new Date(updated.billing_cycle_end), "MMM d, yyyy") : "";
      if (!warnRemoteSync(updated, tenant.company_name)) {
        const where = updated?.remote_sync?.ok ? ` (also on ${serverHost(tenant.remote?.url)})` : "";
        toast.success(newExpiry ? `Plan renewed. New expiry: ${newExpiry}${where}` : `Plan renewed${where}`);
      }
      fetchData();
    } catch (error: any) {
      toast.error(error.message || "Failed to renew plan");
    }
  };

  // Companies are never deleted (their leads/HRMS data would be orphaned) —
  // suspending blocks the CRM, the HRMS module and the HRMS app until re-activated.
  const handleToggleSuspend = async (tenant: Tenant) => {
    const suspend = tenant.status !== "inactive";
    const question = suspend
      ? `Suspend "${tenant.company_name}"? Its staff won't be able to log in to the CRM or HRMS until you re-activate it. No data is deleted.`
      : `Re-activate "${tenant.company_name}"? Its staff will be able to log in again.`;
    if (!window.confirm(question)) return;
    try {
      const updated = await api.put(`/super-admin/tenants/${tenant._id}`, { status: suspend ? "inactive" : "active" });
      if (!warnRemoteSync(updated, tenant.company_name)) toast.success(suspend ? "Customer suspended" : "Customer re-activated");
      fetchData();
    } catch (error: any) {
      toast.error(error.message || "Failed to update status");
    }
  };

  const openManage = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setManageForm({
      company_name: tenant.company_name,
      email: tenant.owner_id?.email || "",
      phonenumber: clampPhone10(tenant.owner_id?.phonenumber || ""),
      password: "",
      plan_id: tenant.plan_id?._id || "",
      status: tenant.status,
      custom_domains: (tenant.custom_domains || []).join(", "),
      login_code: tenant.login_code || "",
      enabled_features: tenant.enabled_features || [],
    });
    setManageErrors({});
    setIsManageOpen(true);
  };

  // After Connect / Disconnect / Sync: the record was re-read (connect copies
  // the server's plan, status and dates), so refresh the dialog too.
  const onRemoteChanged = (t: Tenant) => {
    setSelectedTenant(t);
    setManageForm((f) => ({
      ...f,
      plan_id: t.plan_id?._id || "",
      status: t.status,
      enabled_features: t.enabled_features || [],
    }));
    fetchData();
  };
  const isRemote = !!selectedTenant?.remote?.url;

  // `tenants` is already the server-paginated, search/status-filtered page
  // of rows, and `counts`/`total` come straight from the backend — no
  // client-side filtering pass needed here anymore.

  const StatusBadge = ({ status }: { status: Tenant["status"] }) => {
    const cfg = STATUS_CONFIG[status];
    const Icon = cfg.icon;
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cfg.cls}`}>
        <Icon className="h-3.5 w-3.5" />
        {cfg.label}
      </span>
    );
  };

  const showSkeleton = useSaSkeleton(pageQuery.isPending);
  if (showSkeleton) return <SuperAdminTablePageSkeleton />;

  return (
    <>
      <AgentApiDialog open={agentApiOpen} onClose={() => setAgentApiOpen(false)} />
      <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Customer</h1>
          <p className="text-gray-500 text-sm mt-1">Manage tenant customers, subscriptions, and account status.</p>
        </div>
        <div className="flex items-center gap-2">
        <Button variant="outline" onClick={() => setAgentApiOpen(true)} className="gap-2">
          <KeyRound className="h-4 w-4" />
          Agent API
        </Button>
        <Button onClick={() => { setCreateForm(DEFAULT_CREATE); setCreateErrors({}); setCreateSeparate(false); setCreateRemote(EMPTY_REMOTE_FORM); setIsCreateOpen(true); }} className="bg-blue-600 hover:bg-blue-700 text-white gap-2">
          <Plus className="h-4 w-4" />
          Add Customer
        </Button>
        </div>
      </div>

      {/* Status summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(["active", "trial", "inactive", "expired"] as const).map((s) => {
          const cfg = STATUS_CONFIG[s];
          const Icon = cfg.icon;
          const textCls = cfg.cls.split(" ").find((c) => c.startsWith("text-")) || "text-gray-600";
          return (
            <button
              key={s}
              onClick={() => setStatusFilter(statusFilter === s ? "all" : s)}
              className={`bg-white border rounded-xl p-4 text-left transition-all shadow-sm hover:shadow-md ${
                statusFilter === s ? "border-blue-400 ring-2 ring-blue-100" : "border-gray-200"
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Icon className={`h-4 w-4 ${textCls}`} />
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{cfg.label}</span>
              </div>
              <p className="text-2xl font-bold text-gray-900">{counts[s]}</p>
            </button>
          );
        })}
      </div>

      {/* Table */}
      <TableContainer>
        <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 z-10" />
            <Input
              type="text"
              placeholder="Search by company or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-10 pr-4 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors pr-8"
            />
          </div>
          {statusFilter !== "all" && (
            <button
              onClick={() => setStatusFilter("all")}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded-lg"
            >
              {STATUS_CONFIG[statusFilter as Tenant["status"]]?.label} <X className="h-3 w-3" />
            </button>
          )}
          <span className="text-xs text-gray-400 ml-auto">{total} result{total !== 1 ? "s" : ""}</span>
        </div>

        {tenants.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="p-4 bg-blue-50 rounded-full mb-4">
              <Building2 className="h-8 w-8 text-blue-400" />
            </div>
            <h3 className="text-base font-semibold text-gray-900 mb-1">No customers found</h3>
            <p className="text-sm text-gray-400 max-w-sm">
              {search || statusFilter !== "all" ? "Try adjusting your search or filter." : "Add your first customer using the button above."}
            </p>
          </div>
        ) : (
          <>
          <div className="overflow-x-auto">
            <Table className="min-w-[1180px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">Company Name</TableHead>
                  <TableHead className="whitespace-nowrap">Email ID</TableHead>
                  <TableHead className="whitespace-nowrap">Plan</TableHead>
                  <TableHead className="whitespace-nowrap">Banner Shows</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead className="whitespace-nowrap">Joined</TableHead>
                  <TableHead className={STICKY_ACTION_HEAD}>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenants.map((tenant) => (
                  <TableRow key={tenant._id} className="group">
                    {/* Company */}
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-sm flex-shrink-0">
                          {(tenant.company_name || "?").charAt(0).toUpperCase()}
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          {tenant.company_name ? (
                            <span className="font-semibold text-gray-900 text-sm">{tenant.company_name}</span>
                          ) : (
                            <span className="text-sm italic text-red-500" title="This company has no name. Use Edit to set one.">No name — click Edit</span>
                          )}
                          {tenant.remote?.url && (
                            <span className="flex flex-wrap items-center gap-1">
                              <span
                                title={`Runs on its own server: ${tenant.remote.url}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap"
                              >
                                <Server className="h-3 w-3" /> Own server
                              </span>
                              {tenant.remote.last_sync_ok === false && (
                                <span
                                  title={`Last change was NOT sent to its server: ${tenant.remote.last_sync_error || ""}. Open Edit → Sync now.`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-600 border border-red-200 whitespace-nowrap"
                                >
                                  <AlertTriangle className="h-3 w-3" /> Not synced
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    {/* Email */}
                    <TableCell>
                      {tenant.owner_id?.email ? (
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Mail className="h-3.5 w-3.5 text-gray-300 flex-shrink-0" />
                          {tenant.owner_id.email}
                        </div>
                      ) : tenant.remote?.url ? (
                        <div className="flex items-center gap-2 text-sm text-gray-600" title="Logins are managed on that CRM itself">
                          <Server className="h-3.5 w-3.5 text-gray-300 flex-shrink-0" />
                          {serverHost(tenant.remote.url)}
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400 italic">No owner</span>
                      )}
                    </TableCell>
                    {/* Plan */}
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Package className="h-4 w-4 text-gray-300 flex-shrink-0" />
                        <span className="text-sm text-gray-700 font-medium">
                          {tenant.plan_id ? tenant.plan_id.name : <span className="text-gray-400 italic font-normal">No Plan</span>}
                        </span>
                        {tenant.plan_id?.active === false && (
                          <span
                            title="This plan is Inactive — the company can't log in until the plan is Active again or the company is moved to another plan."
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-600 border border-red-200 whitespace-nowrap"
                          >
                            Plan inactive
                          </span>
                        )}
                      </div>
                    </TableCell>
                    {/* Banner Shows */}
                    <TableCell>
                      {tenant.plan_id?.banner_warning_days ? (() => {
                        const d = tenant.plan_id.banner_warning_days!;
                        const label = d === 7 ? "7 days" : d === 30 ? "1 month" : d === 90 ? "3 months" : d === 180 ? "6 months" : `${d} days`;
                        const cls = d <= 7
                          ? "bg-red-50 text-red-600 border-red-200"
                          : d <= 30
                          ? "bg-amber-50 text-amber-600 border-amber-200"
                          : "bg-blue-50 text-blue-600 border-blue-200";
                        return (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cls}`}>
                            <Bell className="h-3 w-3" />
                            {label} before expiry
                          </span>
                        );
                      })() : (
                        <span className="text-xs text-gray-400 italic whitespace-nowrap">Not set</span>
                      )}
                    </TableCell>
                    {/* Status */}
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <StatusBadge status={tenant.effective_status || tenant.status} />
                        {tenant.status === "trial" && (() => {
                          const days = getDaysLeft(tenant) ?? 0;
                          if (days > 0) {
                            return <span className={`text-[11px] font-semibold ${days <= 3 ? "text-red-500" : days <= 7 ? "text-amber-600" : "text-gray-500"}`}>{days} day{days !== 1 ? "s" : ""} left in trial</span>;
                          }
                          return <span className="text-[11px] text-red-500 font-semibold">Trial ended</span>;
                        })()}
                        {tenant.status === "active" && (() => {
                          if (isLifetimePlan(tenant)) {
                            return <span className="text-[11px] font-semibold text-emerald-600">Lifetime Plan</span>;
                          }
                          const days = getDaysLeft(tenant) ?? 0;
                          if (days > 0) {
                            return <span className={`text-[11px] font-semibold ${days <= 3 ? "text-red-500" : days <= 7 ? "text-amber-600" : "text-gray-500"}`}>{days} day{days !== 1 ? "s" : ""} left</span>;
                          }
                          const grace = graceDaysLeft(tenant);
                          if (grace) {
                            return <span className="text-[11px] text-orange-600 font-semibold">In grace — {grace} day{grace !== 1 ? "s" : ""} left to renew</span>;
                          }
                          return <span className="text-[11px] text-red-500 font-semibold">Plan ended — renew to re-activate</span>;
                        })()}
                        {tenant.status === "expired" && (
                          <span className="text-[11px] text-red-500 font-semibold">Plan ended</span>
                        )}
                      </div>
                    </TableCell>
                    {/* Joined */}
                    <TableCell>
                      {(() => {
                        const joinedDate = new Date(tenant.billing_cycle_start || tenant.createdAt);
                        const expiryDate = getExpiryDate(tenant);
                        const daysLeft = getDaysLeft(tenant);

                        const expiryColor = daysLeft === null
                          ? "text-gray-400"
                          : daysLeft <= 3
                          ? "text-red-500 font-semibold"
                          : daysLeft <= 7
                          ? "text-orange-500 font-semibold"
                          : daysLeft <= 30
                          ? "text-amber-600 font-medium"
                          : "text-gray-400";

                        return (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm text-gray-700">
                              {format(joinedDate, "MMM d, yyyy")}
                            </span>
                            {isLifetimePlan(tenant) && tenant.status !== "trial" ? (
                              <span className="text-[11px] text-emerald-600 font-medium">No expiry (Lifetime)</span>
                            ) : expiryDate && (
                              <span className={`text-[11px] ${expiryColor}`}>
                                Expires: {format(expiryDate, "MMM d, yyyy")}
                                {daysLeft !== null && daysLeft > 0 && (
                                  <span className="ml-1 opacity-75">({daysLeft}d left)</span>
                                )}
                                {daysLeft !== null && daysLeft <= 0 && (
                                  <span className="ml-1 text-red-500"> (expired)</span>
                                )}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </TableCell>
                    {/* Actions */}
                    <TableCell className={STICKY_ACTION_CELL}>
                      <div className="flex items-center justify-end gap-1.5">
                        {(() => {
                          // A suspended company is re-activated, not renewed.
                          if (tenant.status === "inactive") return null;
                          // Nothing to renew without a plan (the backend refuses it).
                          if (!tenant.plan_id) return null;
                          const daysLeft = getDaysLeft(tenant);
                          if (daysLeft === null || daysLeft > 30) return null;
                          return (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRenew(tenant)}
                              className="h-8 text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50 border-emerald-200 bg-emerald-50/50"
                            >
                              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                              Renew
                            </Button>
                          );
                        })()}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openManage(tenant)}
                          className="h-8 text-xs font-medium text-gray-600 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50"
                        >
                          <Edit className="h-3.5 w-3.5 mr-1.5" />
                          Edit
                        </Button>
                        {tenant.login_code && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyLoginLink(tenant.login_code!)}
                            title={companyLoginLink(tenant.login_code)}
                            className="h-8 text-xs font-medium text-gray-600 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50"
                          >
                            <Link2 className="h-3.5 w-3.5 mr-1.5" />
                            Copy link
                          </Button>
                        )}
                        {tenant.status === "inactive" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleSuspend(tenant)}
                            className="h-8 text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50"
                          >
                            <PlayCircle className="h-3.5 w-3.5 mr-1.5" />
                            Re-activate
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleSuspend(tenant)}
                            className="h-8 text-xs font-medium text-red-600 hover:text-red-700 hover:border-red-200 hover:bg-red-50"
                          >
                            <Ban className="h-3.5 w-3.5 mr-1.5" />
                            Suspend
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <TablePagination page={currentPage} pageSize={itemsPerPage} total={total} onPageChange={setCurrentPage} />
          </>
        )}
      </TableContainer>
    </div>

    {/* ── Add Customer Modal ── */}
    {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 overscroll-contain">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-600" />
                Add New Customer
              </h2>
              <button onClick={() => setIsCreateOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4 overflow-y-auto overscroll-contain">
              {/* Company Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{!createSeparate && <span className="text-red-500 mr-1">*</span>}Company Name</label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 z-10" />
                  <Input
                    type="text"
                    required={!createSeparate}
                    value={createForm.company_name}
                    onChange={(e) => setCreateForm({ ...createForm, company_name: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 pr-8"
                    placeholder={createSeparate ? "Blank = use the name on that server" : "e.g. Acme Corp"}
                  />
                </div>
              </div>

              {/* Where this company runs */}
              <button
                type="button"
                role="switch"
                aria-checked={createSeparate}
                onClick={() => setCreateSeparate((v) => !v)}
                className={`w-full flex items-center justify-between gap-3 p-3 rounded-lg border text-left transition-all ${
                  createSeparate ? "bg-indigo-50 border-indigo-200" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                }`}
              >
                <span className="min-w-0">
                  <span className={`flex items-center gap-1.5 text-sm font-medium ${createSeparate ? "text-indigo-800" : "text-gray-700"}`}>
                    <Server className="h-4 w-4" /> Runs on its own server
                  </span>
                  <span className="block text-[11px] text-gray-500">Separate CRM + database (e.g. Rudraverse). Only its plan is managed from here.</span>
                </span>
                <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${createSeparate ? "bg-indigo-600" : "bg-gray-300"}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${createSeparate ? "left-[18px]" : "left-0.5"}`} />
                </span>
              </button>

              {createSeparate && (
                <>
                  <RemoteFields value={createRemote} onChange={setCreateRemote} />
                  <p className="text-[11px] text-amber-700">
                    The connection is checked first. Its current plan, status and dates are read from that server — nothing is changed there.
                  </p>
                </>
              )}

              {!createSeparate && (<>
              {/* Custom Domain */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Custom Domain (optional)</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    value={createForm.custom_domains}
                    onChange={(e) => setCreateForm({ ...createForm, custom_domains: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="e.g. erp.trinetratechnoworld.com"
                  />
                </div>
                <p className="text-[11px] text-gray-400">
                  Locks login + branding to this customer on this domain. Leave blank for the shared multi-tenant domain.
                </p>
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide"><span className="text-red-500 mr-1">*</span>Email ID</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="admin@company.com"
                  />
                </div>
                {createErrors.email && <p className="text-[11px] font-medium text-red-600">{createErrors.email}</p>}
              </div>

              {/* Owner mobile — one mobile = one account, exactly 10 digits */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide"><span className="text-red-500 mr-1">*</span>Mobile Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={createForm.phonenumber}
                    onChange={(e) => setCreateForm({ ...createForm, phonenumber: clampPhone10(e.target.value) })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="10-digit mobile"
                  />
                </div>
                {createErrors.phone && <p className="text-[11px] font-medium text-red-600">{createErrors.phone}</p>}
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide"><span className="text-red-500 mr-1">*</span>Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-10 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="Min. 8 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {createErrors.password && <p className="text-[11px] font-medium text-red-600">{createErrors.password}</p>}
              </div>

              {/* Plan */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Plan</label>
                <div className="relative">
                  <Package className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none z-10" />
                  <Select
                    value={createForm.plan_id}
                    onValueChange={(val) => setCreateForm({ ...createForm, plan_id: val })}
                  >
                    <SelectTrigger className="w-full pl-9 h-10 bg-white border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500">
                      <SelectValue placeholder="Select a plan" />
                    </SelectTrigger>
                    <SelectContent>
                      {plans.filter((p) => p.active !== false).map((p) => (
                        <SelectItem key={p._id} value={p._id}>
                          <span className="flex items-center gap-2">
                            <Package className="h-3.5 w-3.5 text-gray-400" />
                            <span>{p.name}</span>
                            <span className="text-gray-400 text-xs">— {planPriceLabel(p.price, p.billing_cycle)}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              </>)}

              <div className="pt-3 flex justify-end gap-3 border-t border-gray-100">
                <Button type="button" onClick={() => setIsCreateOpen(false)} variant="ghost">Cancel</Button>
                <Button
                  type="submit"
                  disabled={createBusy || (createSeparate && (!createRemote.url || !createRemote.remote_tenant_id || !createRemote.secret))}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {createBusy ? "Connecting…" : createSeparate ? "Check & Add" : "Add Customer"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Manage Subscription Modal ── */}
      {isManageOpen && selectedTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 overscroll-contain">
          <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
              <div>
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <Edit className="h-4 w-4 text-blue-600" />
                  Edit Customer — {selectedTenant.company_name}
                </h2>
                {selectedTenant.owner_id?.email && (
                  <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                    <Mail className="h-3 w-3" /> {selectedTenant.owner_id.email}
                  </p>
                )}
              </div>
              <button onClick={() => setIsManageOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleManageSave} className="p-6 space-y-4 overflow-y-auto overscroll-contain">
              {/* Company Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide"><span className="text-red-500 mr-1">*</span>Company Name</label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 z-10" />
                  <Input
                    type="text"
                    required
                    value={manageForm.company_name}
                    onChange={(e) => setManageForm({ ...manageForm, company_name: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 pr-8"
                    placeholder="e.g. Acme Corp"
                  />
                </div>
              </div>

              {/* Company on its own CRM server: connect / test / sync */}
              <SeparateServerPanel
                tenantId={selectedTenant._id}
                companyName={selectedTenant.company_name}
                remote={selectedTenant.remote}
                hasOwner={!!selectedTenant.owner_id}
                onChanged={onRemoteChanged}
              />

              {/* Logins of a company on its own server live on that server. */}
              {!isRemote && (<>
              {/* Custom Domain */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Custom Domain (optional)</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    value={manageForm.custom_domains}
                    onChange={(e) => setManageForm({ ...manageForm, custom_domains: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="e.g. erp.trinetratechnoworld.com"
                  />
                </div>
                <p className="text-[11px] text-gray-400">
                  Locks login + branding to this customer on this domain. Leave blank for the shared multi-tenant domain.
                </p>
              </div>

              {/* Login code — this company's own login link on the shared domain */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Login Code (optional)</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      value={manageForm.login_code}
                      onChange={(e) => setManageForm({ ...manageForm, login_code: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) })}
                      className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      placeholder={`e.g. ${suggestLoginCode(manageForm.company_name) || "acme"}`}
                    />
                  </div>
                  {!manageForm.login_code && manageForm.company_name && (
                    <button
                      type="button"
                      onClick={() => setManageForm({ ...manageForm, login_code: suggestLoginCode(manageForm.company_name) })}
                      className="px-3 rounded-lg border border-gray-300 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                    >
                      Suggest
                    </button>
                  )}
                </div>
                {manageForm.login_code ? (
                  <div className="flex items-center gap-2 text-[11px] text-gray-500">
                    <span className="truncate">{companyLoginLink(manageForm.login_code)}</span>
                    <button
                      type="button"
                      onClick={() => copyLoginLink(manageForm.login_code)}
                      className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline shrink-0"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400">
                    Gives this company its own login link with its logo and name. Only changes branding, not who can log in.
                  </p>
                )}
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{(selectedTenant?.owner_id || manageForm.password) && <span className="text-red-500 mr-1">*</span>}Email ID</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="email"
                    required={!!selectedTenant?.owner_id || !!manageForm.password}
                    value={manageForm.email}
                    onChange={(e) => setManageForm({ ...manageForm, email: e.target.value })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="admin@company.com"
                  />
                </div>
                {manageErrors.email && <p className="text-[11px] font-medium text-red-600">{manageErrors.email}</p>}
              </div>

              {/* Owner mobile — required; older companies without one are asked here */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{(selectedTenant?.owner_id || manageForm.password) && <span className="text-red-500 mr-1">*</span>}Owner Mobile Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required={!!(selectedTenant?.owner_id || manageForm.password || manageForm.email)}
                    maxLength={10}
                    value={manageForm.phonenumber}
                    onChange={(e) => setManageForm({ ...manageForm, phonenumber: clampPhone10(e.target.value) })}
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="10-digit mobile"
                  />
                </div>
                {manageErrors.phone && <p className="text-[11px] font-medium text-red-600">{manageErrors.phone}</p>}
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={manageForm.password}
                    onChange={(e) => setManageForm({ ...manageForm, password: e.target.value })}
                    // Stop the browser autofilling a saved password here — a
                    // silent autofill would reset the owner's password on Save.
                    autoComplete="new-password"
                    className="w-full bg-white border border-gray-300 rounded-lg pl-9 pr-10 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="Leave blank to keep current password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {manageErrors.password && <p className="text-[11px] font-medium text-red-600">{manageErrors.password}</p>}
              </div>
              </>)}

              {/* Plan */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Plan</label>
                <div className="relative">
                  <Package className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none z-10" />
                  <Select
                    value={manageForm.plan_id || "none"}
                    onValueChange={(val) => setManageForm({ ...manageForm, plan_id: val === "none" ? "" : val })}
                  >
                    <SelectTrigger className="w-full pl-9 h-10 bg-white border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500">
                      <SelectValue placeholder="Select a plan" />
                    </SelectTrigger>
                    <SelectContent>
                      {/* "" is sent as "no plan" (tenant_controller.updateTenant). */}
                      <SelectItem value="none">
                        <span className="text-gray-500 italic">No Plan</span>
                      </SelectItem>
                      {plans.filter((p) => p.active !== false || p._id === manageForm.plan_id).map((p) => (
                        <SelectItem key={p._id} value={p._id}>
                          <span className="flex items-center gap-2">
                            <Package className="h-3.5 w-3.5 text-gray-400" />
                            <span>{p.name}</span>
                            <span className="text-gray-400 text-xs">— {planPriceLabel(p.price, p.billing_cycle)}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Status */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Account Status</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(["trial", "active", "inactive", "expired"] as const).map((s) => {
                    const cfg = STATUS_CONFIG[s];
                    const Icon = cfg.icon;
                    const isSelected = manageForm.status === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setManageForm({ ...manageForm, status: s })}
                        className={`flex items-center gap-2 p-3 rounded-lg border text-sm font-medium transition-all ${
                          isSelected ? `${cfg.cls} ring-2 ring-offset-1 ring-current/20` : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <Icon className="h-4 w-4 flex-shrink-0" />
                        <div className="text-left">
                          <div>{cfg.label}</div>
                          <div className="text-[10px] font-normal opacity-60">
                            {s === "trial" && "Free period"}
                            {s === "active" && "Paid & active"}
                            {s === "inactive" && "Suspended"}
                            {s === "expired" && "Plan ended"}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional add-on features for this company */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Add-on features</label>
                <div className="space-y-2">
                  {TENANT_FEATURES.filter((f) => !(selectedTenant.locked_features || []).includes(f.key)).map((f) => {
                    const on = manageForm.enabled_features.includes(f.key);
                    return (
                      <button
                        key={f.key}
                        type="button"
                        role="switch"
                        aria-checked={on}
                        onClick={() =>
                          setManageForm({
                            ...manageForm,
                            enabled_features: on
                              ? manageForm.enabled_features.filter((k) => k !== f.key)
                              : [...manageForm.enabled_features, f.key],
                          })
                        }
                        className={`w-full flex items-center justify-between gap-3 p-3 rounded-lg border text-left transition-all ${
                          on ? "bg-blue-50 border-blue-200" : "bg-gray-50 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className={`block text-sm font-medium ${on ? "text-blue-800" : "text-gray-700"}`}>{f.label}</span>
                          <span className="block text-[11px] text-gray-500">{f.hint}</span>
                        </span>
                        <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-blue-600" : "bg-gray-300"}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-3 border-t border-gray-100">
                <Button type="button" onClick={() => setIsManageOpen(false)} variant="ghost">Cancel</Button>
                <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white">Save Changes</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
