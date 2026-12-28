// Credentials table + Add/Edit form + History (log + old passwords), used by the Credentials page,
// the customer "Vault" tab (clientId) and the project "Credentials" tab
// (projectId). Passwords are never in the list: 👁 / copy fetch one entry's
// password from the server, which logs who opened or copied it.
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  AlarmClock, Copy, CreditCard, Download, Eye, EyeOff, ExternalLink, History, KeyRound, Paperclip, Pencil, Plus, RefreshCw, Search,
  ShieldAlert, ShieldCheck, Trash2, Upload, Users, FolderKanban, X,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { credentialService, saveBlob } from "@/api/services/credential.service";
import { ImportDialog, type ImportColumn } from "@/components/ui/import-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TablePagination, TableRow,
  STICKY_ACTION_CELL, STICKY_ACTION_HEAD,
} from "@/components/ui/table";
import { tr } from "@/lib/i18nText";
import { ALL_DATES, inDateFilter, type DateFilterValue } from "@/lib/dateRange";
import { RuleFilter, useRuleFilter, ruleFilterParams, type FilterField } from "@/components/ui/rule-filter";

export const CREDENTIAL_CATEGORIES: { value: string; label: string }[] = [
  { value: "website", label: "Website admin" },
  { value: "hosting", label: "Hosting / cPanel" },
  { value: "server", label: "Server (SSH)" },
  { value: "ftp", label: "FTP" },
  { value: "database", label: "Database" },
  { value: "email", label: "Email" },
  { value: "domain", label: "Domain" },
  { value: "social", label: "Social media" },
  { value: "ads", label: "Ads account" },
  { value: "api", label: "API key" },
  { value: "bank", label: "Bank / Payment gateway" },
  { value: "card", label: "Card (Debit / Credit)" },
  { value: "wifi", label: "Wi-Fi" },
  { value: "software", label: "Software / licence" },
  { value: "aws", label: "AWS" },
  { value: "github", label: "GitHub" },
  { value: "nas", label: "NAS" },
  { value: "shopify", label: "Shopify" },
  { value: "other", label: "Other" },
];
const CATEGORY_LABEL = Object.fromEntries(CREDENTIAL_CATEGORIES.map((c) => [c.value, c.label]));

const VISIBILITY_OPTIONS = [
  { value: "all_staff", label: "Everyone with access" },
  { value: "admins", label: "Admins only (password)" },
  { value: "selected", label: "Selected staff" },
  { value: "self", label: "Only me" },
];
const VISIBILITY_LABEL: Record<string, string> = { all_staff: "Everyone", admins: "Admins only", self: "Only me", selected: "Selected staff" };

const ROTATE_DEFAULT = [0, 30, 60, 90, 180, 365];
export const rotateLabel = (d: number) => (!d ? "Never" : d === 365 ? "Every year" : `Every ${d} days`);

/** "Change by 12 Jan" / "Expired 3 days ago" for the table badge. */
export const expiryText = (status: string | null | undefined, expiresAt: string | null | undefined, now = new Date()) => {
  if (!status || !expiresAt || status === "ok") return "";
  const d = new Date(expiresAt);
  if (status === "expired") {
    const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
    return days <= 0 ? "Password expired today" : `Password expired ${days} day${days === 1 ? "" : "s"} ago`;
  }
  return `Change by ${format(d, "dd MMM")}`;
};

// ---- payment cards -------------------------------------------------------------
const cardDigits = (v: string) => (v || "").replace(/\D/g, "");
/** "4111111111111111" -> "4111 1111 1111 1111" (Amex 4-6-5). */
export const formatCardNumber = (v: string) => {
  const d = cardDigits(v).slice(0, 19);
  if (/^3[47]/.test(d)) return [d.slice(0, 4), d.slice(4, 10), d.slice(10, 15)].filter(Boolean).join(" ");
  return d.replace(/(\d{4})(?=\d)/g, "$1 ");
};
/** Typing "0828" -> "08/28". */
export const formatExpiryInput = (v: string) => {
  const d = cardDigits(v).slice(0, 4);
  if (d.length === 1 && Number(d) > 1) return `0${d}/`;
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};
export const cardBrandOf = (v: string) => {
  const n = cardDigits(v);
  if (!n) return "";
  if (/^3[47]/.test(n)) return "Amex";
  if (/^4/.test(n)) return "Visa";
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n)) return "Mastercard";
  if (/^(60|65|81|82|508|353|356)/.test(n)) return "RuPay";
  if (/^3(0[0-5]|[68])/.test(n)) return "Diners";
  if (/^35/.test(n)) return "JCB";
  if (/^(5[06-9]|6\d)/.test(n)) return "Maestro";
  return "Card";
};
export const luhnOk = (v: string) => {
  const n = cardDigits(v);
  if (n.length < 12 || n.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let d = Number(n[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
};
const cardBadge = (status?: string | null, expiry?: string) =>
  status === "expired" ? "Card expired" : status === "soon" ? `Card expires ${expiry}` : "";

const ACTION_LABEL: Record<string, string> = {
  created: "Added", updated: "Changed", viewed: "Opened password", copied: "Copied password", deleted: "Deleted",
  exported: "Exported",
};

/** Columns of the Import popup / sample file (same names as the Excel export). */
export const CREDENTIAL_IMPORT_COLUMNS: ImportColumn[] = [
  { key: "Title", sample: "ABC Client – cPanel", required: true, core: true, aliases: ["Name"] },
  { key: "Type", sample: "Hosting / cPanel", core: true, aliases: ["Category"] },
  { key: "Linked To", sample: "Customer", core: true, aliases: ["Link", "Link Type"] },
  { key: "Customer", sample: "ABC Pvt Ltd", core: true, aliases: ["Client", "Company"] },
  { key: "Project", sample: "", core: true },
  { key: "Login Link", sample: "https://abc.com/cpanel", core: true, aliases: ["URL", "Link URL", "Website"] },
  { key: "Username", sample: "abc_admin", core: true, aliases: ["User", "Email", "Login"] },
  { key: "Password", sample: "S3cret!pass", core: true, aliases: ["Pass"] },
  { key: "Host", sample: "103.21.10.5", aliases: ["Server", "IP"] },
  { key: "Port", sample: 2083 },
  { key: "Notes", sample: "", aliases: ["Description", "Note"] },
  { key: "Who Can See", sample: "Everyone", aliases: ["Visibility"], label: "Who Can See (Everyone / Admins only / Only me)" },
  { key: "Change Password Every (days)", sample: 90, aliases: ["Rotate Days", "Change Password Every"] },
  { key: "2FA Setup Key", sample: "", aliases: ["2FA", "TOTP", "2FA Key", "OTP Secret"] },
  { key: "Card Holder", sample: "", aliases: ["Name on Card", "Card Name"] },
  { key: "Card Number", sample: "", aliases: ["Card No", "Card No."] },
  { key: "CVV", sample: "", aliases: ["CVC"] },
  { key: "Card Expiry", sample: "", aliases: ["Expiry", "Exp Date", "Expiry Date", "Valid Thru"], label: "Card Expiry (MM/YY)" },
];

const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

const HIDE_AFTER_MS = 30_000;

export const generatePassword = (length = 16) => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
};

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

type Row = {
  _id: string; title: string; category: string; link_type: "internal" | "customer" | "project";
  client: { _id: string; company: string } | null; project: { _id: string; name: string } | null;
  url: string; username: string; host: string; port: string; visibility: string;
  has_password: boolean; has_notes: boolean; has_totp?: boolean; file_count?: number;
  has_card?: boolean; card_brand?: string; card_last4?: string; card_expiry?: string; card_status?: "ok" | "soon" | "expired" | null; updatedAt: string; created_by: { name: string } | null;
  can_view_password: boolean; can_edit: boolean; can_delete: boolean;
  shared_with?: { _id: string; name: string }[];
  rotate_days?: number; expires_at?: string | null; expiry_status?: "ok" | "soon" | "expired" | null;
};

type Form = {
  title: string; category: string; link_type: string; client: string; project: string;
  url: string; username: string; password: string; host: string; port: string; notes: string; visibility: string;
  shared_with: string[]; rotate_days: string; totp: string;
  card_holder: string; card_number: string; card_expiry: string; card_cvv: string;
};

const emptyForm = (clientId?: string, projectId?: string): Form => ({
  title: "", category: "other",
  link_type: projectId ? "project" : clientId ? "customer" : "internal",
  client: clientId || "", project: projectId || "",
  url: "", username: "", password: "", host: "", port: "", notes: "", visibility: "all_staff",
  shared_with: [], rotate_days: "0", totp: "",
  card_holder: "", card_number: "", card_expiry: "", card_cvv: "",
});

const sharedText = (r: Row) => {
  const names = (r.shared_with || []).map((s) => s.name);
  if (!names.length) return VISIBILITY_LABEL.selected;
  return names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
};

const linkText = (r: Row) =>
  r.link_type === "project" ? `Project: ${r.project?.name || "—"}` : r.link_type === "customer" ? r.client?.company || "Customer" : "Internal";

interface Props {
  clientId?: string;
  projectId?: string;
  /** Hide the Linked-to filter and column (customer / project tabs). */
  embedded?: boolean;
}

export function CredentialsPanel({ clientId, projectId, embedded = false }: Props) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(ALL_DATES); // Project > Credentials, by last update
  // Type / password age / link etc. live in the "Filter" button (rules run in the API).
  const filterKey = embedded ? "credentials-tab" : "credentials";
  const [ruleFilter, setRuleFilter] = useRuleFilter(filterKey);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState("25");
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealedCard, setRevealedCard] = useState<Record<string, { holder: string; number: string; cvv: string; expiry: string }>>({});
  const [cardOpen, setCardOpen] = useState(false);
  const [showCvv, setShowCvv] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [form, setForm] = useState<Form>(emptyForm(clientId, projectId));
  const [secretLoaded, setSecretLoaded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [historyFor, setHistoryFor] = useState<Row | null>(null);
  const [oldPasswords, setOldPasswords] = useState<any[] | null>(null);
  const [oldLoading, setOldLoading] = useState(false);
  // Bulk "Assign to project" (main Credentials page) and the read-only view.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkProject, setBulkProject] = useState("");
  const [viewing, setViewing] = useState<Row | null>(null);
  const [otpFor, setOtpFor] = useState<Row | null>(null);
  const [otp, setOtp] = useState<{ code: string; expires_in: number; period: number; issuer?: string; account?: string } | null>(null);
  const [otpLeft, setOtpLeft] = useState(0);
  const [otpError, setOtpError] = useState("");
  const [filesFor, setFilesFor] = useState<Row | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPasswords, setExportPasswords] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importResult, setImportResult] = useState<{ message: string; errors: { row: number; title?: string; message: string }[] } | null>(null);

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const params = { client: clientId, project: projectId, ...ruleFilterParams(ruleFilter) };
  const { data: rows = [], isLoading, error } = useQuery<Row[]>({
    queryKey: ["credentials", params],
    queryFn: () => credentialService.list(params),
  });
  const { data: options } = useQuery<any>({ queryKey: ["credentials-options"], queryFn: credentialService.options });
  const can = options?.can || {};

  const filterFields: FilterField[] = useMemo(() => {
    const staffOpts = (options?.staff || []).map((x: any) => ({ value: String(x._id), label: x.name }));
    return [
      { key: "title", label: "Title", type: "text" },
      { key: "username", label: "Username", type: "text" },
      { key: "url", label: "Login link", type: "text" },
      { key: "host", label: "Host / server", type: "text" },
      { key: "port", label: "Port", type: "text" },
      { key: "category", label: "Type", type: "select", options: CREDENTIAL_CATEGORIES },
      ...(embedded ? [] : ([
        { key: "link_type", label: "Linked To", type: "select", options: [{ value: "internal", label: "Internal" }, { value: "customer", label: "Customer" }, { value: "project", label: "Project" }] },
        { key: "client", label: "Customer", type: "select", options: (options?.clients || []).map((c: any) => ({ value: String(c._id), label: c.company })) },
        { key: "project", label: "Project", type: "select", options: (options?.projects || []).map((p: any) => ({ value: String(p._id), label: p.name })) },
      ] as FilterField[])),
      { key: "visibility", label: "Who Can See", type: "select", options: Object.entries(VISIBILITY_LABEL).map(([value, label]) => ({ value, label })) },
      { key: "shared_with", label: "Shared With", type: "select", options: staffOpts },
      { key: "created_by", label: "Created By", type: "select", options: staffOpts },
      { key: "rotate_days", label: "Change password every (days)", type: "number" },
      { key: "password_changed_at", label: "Password changed", type: "date" },
      { key: "expires_at", label: "Password change due", type: "date" },
      { key: "createdAt", label: "Created Date", type: "date" },
      { key: "updatedAt", label: "Last Updated", type: "date" },
      { key: "due_for_change", label: "Due for change", type: "preset" },
      { key: "expired", label: "Password expired", type: "preset" },
      { key: "has_totp", label: "Has 2FA", type: "preset" },
      { key: "has_card", label: "Has card", type: "preset" },
      { key: "no_password", label: "No password", type: "preset" },
      { key: "created_by_me", label: "Created by me", type: "preset" },
    ];
  }, [options, embedded]);

  const { data: history = [], isLoading: historyLoading } = useQuery<any[]>({
    queryKey: ["credential-logs", historyFor?._id],
    queryFn: () => credentialService.logs(historyFor!._id),
    enabled: !!historyFor,
  });

  const { data: files = [], isLoading: filesLoading } = useQuery<any[]>({
    queryKey: ["credential-files", filesFor?._id],
    queryFn: () => credentialService.files(filesFor!._id),
    enabled: !!filesFor,
  });

  // 2FA code: fetched when the dialog opens and again when it runs out.
  const loadOtp = async (r: Row) => {
    try {
      const o = await credentialService.otp(r._id);
      setOtp(o);
      setOtpLeft(o.expires_in);
      setOtpError("");
    } catch (e: any) {
      setOtp(null);
      setOtpError(errMsg(e, "Could not get the 2FA code"));
    }
  };
  useEffect(() => {
    if (!otpFor) return;
    loadOtp(otpFor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otpFor]);
  useEffect(() => {
    if (!otpFor || !otp) return;
    if (otpLeft <= 0) { loadOtp(otpFor); return; }
    const t = setTimeout(() => setOtpLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otpFor, otp, otpLeft]);
  const openOtp = (r: Row) => { setOtp(null); setOtpError(""); setOtpFor(r); };

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return rows.filter((r) =>
      inDateFilter(r.updatedAt, dateFilter) &&
      (!s || [r.title, r.username, r.url, r.host, r.client?.company, r.project?.name, r.card_last4].some((v) => (v || "").toLowerCase().includes(s))),
    );
  }, [rows, search, dateFilter]);

  const size = pageSize === "All" ? Math.max(filtered.length, 1) : parseInt(pageSize, 10) || 25;
  const totalPages = Math.max(1, Math.ceil(filtered.length / size));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * size, currentPage * size);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["credentials"] });

  const saveMutation = useMutation({
    mutationFn: (body: any) => (editing ? credentialService.update(editing._id, body) : credentialService.create(body)),
    onSuccess: () => {
      toast.success(editing ? "Credential updated" : "Credential added");
      setFormOpen(false);
      refresh();
      if (editing) {
        hide(editing._id);
        queryClient.invalidateQueries({ queryKey: ["credential-logs", editing._id] });
      }
    },
    onError: (e: any) => toast.error(errMsg(e, "Could not save the credential")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => credentialService.remove(id),
    onSuccess: () => { toast.success(tr("Credential deleted")); refresh(); },
    onError: (e: any) => toast.error(errMsg(e, "Could not delete the credential")),
  });

  const importMutation = useMutation({
    mutationFn: (rows: any[]) => credentialService.importRows(rows),
    onSuccess: (res: any) => {
      refresh();
      if (res?.errors?.length) setImportResult({ message: res.message, errors: res.errors });
      else toast.success(res?.message || "Imported");
    },
    onError: (e: any) => toast.error(errMsg(e, "Could not import")),
  });

  const runExport = async () => {
    setExporting(true);
    try {
      const blob = await credentialService.exportExcel(exportPasswords);
      saveBlob(blob, `credentials-${format(new Date(), "yyyy-MM-dd")}.xlsx`);
      toast.success(exportPasswords ? "Exported with passwords – keep the file safe" : "Exported");
      setExportOpen(false);
      queryClient.invalidateQueries({ queryKey: ["credential-logs"] });
    } catch (e: any) {
      toast.error(errMsg(e, "Could not export"));
    } finally {
      setExporting(false);
    }
  };

  const refreshFiles = () => {
    queryClient.invalidateQueries({ queryKey: ["credential-files", filesFor?._id] });
    refresh();
  };
  const uploadFiles = async (list: FileList | null) => {
    if (!filesFor || !list?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(list)) {
        if (f.size > 1024 * 1024) { toast.error(`${f.name}: too large (1 MB max)`); continue; }
        try {
          await credentialService.uploadFile(filesFor._id, f);
          toast.success(`${f.name} added`);
        } catch (e: any) {
          toast.error(`${f.name}: ${errMsg(e, "upload failed")}`);
        }
      }
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
      refreshFiles();
    }
  };
  const downloadFile = async (f: any) => {
    if (!filesFor) return;
    try {
      saveBlob(await credentialService.downloadFile(filesFor._id, f._id), f.name);
    } catch (e: any) {
      toast.error(errMsg(e, "Could not download the file"));
    }
  };
  const removeFile = async (f: any) => {
    if (!filesFor || !confirm(`Remove "${f.name}"?`)) return;
    try {
      await credentialService.deleteFile(filesFor._id, f._id);
      toast.success(tr("File removed"));
      refreshFiles();
    } catch (e: any) {
      toast.error(errMsg(e, "Could not remove the file"));
    }
  };

  const hide = (id: string) => {
    clearTimeout(timers.current[id]);
    setRevealed((p) => { const n = { ...p }; delete n[id]; return n; });
    setRevealedCard((p) => { const n = { ...p }; delete n[id]; return n; });
  };

  const revealCard = async (r: Row) => {
    if (revealedCard[r._id]) return hide(r._id);
    try {
      const s = await credentialService.getSecret(r._id, "view");
      if (!s.card) return toast.error(tr("No card saved"));
      setRevealedCard((p) => ({ ...p, [r._id]: s.card }));
      clearTimeout(timers.current[r._id]);
      timers.current[r._id] = setTimeout(() => hide(r._id), HIDE_AFTER_MS);
    } catch (e: any) {
      toast.error(errMsg(e, "Could not open the card"));
    }
  };
  const copyCardNumber = async (r: Row) => {
    try {
      const s = await credentialService.getSecret(r._id, "copy");
      await copyText(s.card?.number || "", "Card number");
    } catch (e: any) {
      toast.error(errMsg(e, "Could not copy the card number"));
    }
  };

  const reveal = async (r: Row) => {
    if (revealed[r._id] !== undefined) return hide(r._id);
    try {
      const s = await credentialService.getSecret(r._id, "view");
      setRevealed((p) => ({ ...p, [r._id]: s.password || "" }));
      clearTimeout(timers.current[r._id]);
      timers.current[r._id] = setTimeout(() => hide(r._id), HIDE_AFTER_MS);
    } catch (e: any) {
      toast.error(errMsg(e, "Could not open the password"));
    }
  };

  const copyText = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error(tr("Could not copy (the browser blocked the clipboard)"));
    }
  };

  const copyPassword = async (r: Row) => {
    try {
      const s = await credentialService.getSecret(r._id, "copy");
      await copyText(s.password || "", "Password");
    } catch (e: any) {
      toast.error(errMsg(e, "Could not copy the password"));
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm(clientId, projectId));
    setSecretLoaded(true);
    setShowPassword(false);
    setShowCvv(false);
    setCardOpen(false);
    setFormOpen(true);
  };

  const openEdit = async (r: Row) => {
    setEditing(r);
    setShowPassword(false);
    setForm({
      title: r.title, category: r.category, link_type: r.link_type,
      client: r.client?._id || "", project: r.project?._id || "",
      url: r.url, username: r.username, password: "", host: r.host, port: r.port, notes: "", visibility: r.visibility,
      shared_with: (r.shared_with || []).map((x) => x._id), rotate_days: String(r.rotate_days || 0), totp: "",
      card_holder: "", card_number: "", card_expiry: r.card_expiry || "", card_cvv: "",
    });
    setShowCvv(false);
    setCardOpen(!!r.has_card);
    setSecretLoaded(false);
    setFormOpen(true);
    if (r.can_view_password) {
      try {
        const s = await credentialService.getSecret(r._id, "edit");
        setForm((f) => ({
          ...f, password: s.password || "", notes: s.notes || "", totp: s.totp || "",
          ...(s.card ? {
            card_holder: s.card.holder || "", card_number: formatCardNumber(s.card.number || ""),
            card_expiry: s.card.expiry || "", card_cvv: s.card.cvv || "",
          } : {}),
        }));
        setSecretLoaded(true);
      } catch {
        /* keep the "leave blank to keep" mode */
      }
    }
  };

  const submit = () => {
    if (!form.title.trim()) return toast.error(tr("Title is required"));
    if (form.link_type === "customer" && !form.client) return toast.error(tr("Choose the customer"));
    if (form.link_type === "project" && !form.project) return toast.error(tr("Choose the project"));
    if (form.visibility === "selected" && form.shared_with.length === 0) return toast.error(tr("Choose at least one staff member to share with"));
    const cardTyped = !!(form.card_holder.trim() || cardDigits(form.card_number) || form.card_cvv.trim() || (form.card_expiry.trim() && form.card_expiry !== editing?.card_expiry));
    const keepSavedCard = !!editing?.has_card && !secretLoaded && !cardTyped;
    let card: any;
    if (cardTyped) {
      if (!cardDigits(form.card_number)) return toast.error(tr("Enter the card number"));
      if (!luhnOk(form.card_number)) return toast.error(tr("Card number is not valid – please check the digits"));
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(form.card_expiry.trim())) return toast.error(tr("Card expiry must be MM/YY, e.g. 08/28"));
      if (form.card_cvv && !/^\d{3,4}$/.test(form.card_cvv)) return toast.error(tr("CVV must be 3 or 4 digits"));
      card = { holder: form.card_holder.trim(), number: cardDigits(form.card_number), cvv: form.card_cvv.trim(), expiry: form.card_expiry.trim() };
    } else if (form.category === "card" && !keepSavedCard) {
      return toast.error(tr("Enter the card number"));
    } else if (editing?.has_card && secretLoaded) {
      card = null; // the boxes were emptied: remove the card
    }
    const body: any = {
      title: form.title, category: form.category, link_type: form.link_type, url: form.url, username: form.username,
      host: form.host, port: form.port, visibility: form.visibility, rotate_days: Number(form.rotate_days) || 0,
    };
    if (form.visibility === "selected") body.shared_with = form.shared_with;
    if (form.link_type === "customer") body.client = form.client;
    if (form.link_type === "project") body.project = form.project;
    // Editing without the password loaded: an empty box means "keep it".
    if (secretLoaded || form.password) body.password = form.password;
    if (secretLoaded || form.notes) body.notes = form.notes;
    if (secretLoaded || form.totp.trim()) body.totp = form.totp.trim();
    if (card !== undefined) body.card = card;
    saveMutation.mutate(body);
  };

  const handleDelete = (r: Row) => {
    if (confirm(`Delete "${r.title}"? This cannot be undone.`)) deleteMutation.mutate(r._id);
  };

  const clientOptions = (options?.clients || []).map((c: any) => ({ value: c._id, label: c.company }));
  const projectOptions = (options?.projects || [])
    .filter((p: any) => !clientId || String(p.client) === String(clientId))
    .map((p: any) => ({ value: p._id, label: p.name }));
  const staffOptions = (options?.staff || []).map((x: any) => ({ value: String(x._id), label: x.name }));
  const rotateChoices: number[] = options?.rotate_days || ROTATE_DEFAULT;
  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const openHistory = (r: Row) => { setOldPasswords(null); setHistoryFor(r); };
  const loadOldPasswords = async () => {
    if (!historyFor) return;
    setOldLoading(true);
    try {
      setOldPasswords(await credentialService.passwordHistory(historyFor._id));
      queryClient.invalidateQueries({ queryKey: ["credential-logs", historyFor._id] });
    } catch (e: any) {
      toast.error(errMsg(e, "Could not open the old passwords"));
    } finally {
      setOldLoading(false);
    }
  };
  const canBulk = !embedded;
  const colSpan = embedded ? 7 : 9;
  const editableOnPage = pageRows.filter((r) => r.can_edit);
  const allOnPage = editableOnPage.length > 0 && editableOnPage.every((r) => selected.has(r._id));
  const toggleOne = (id: string, on: boolean) =>
    setSelected((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const toggleAllOnPage = (on: boolean) =>
    setSelected((s) => { const n = new Set(s); editableOnPage.forEach((r) => (on ? n.add(r._id) : n.delete(r._id))); return n; });

  const bulkMutation = useMutation({
    mutationFn: () => credentialService.bulkProject([...selected], bulkProject),
    onSuccess: (r: any) => {
      const name = projectOptions.find((p: any) => p.value === bulkProject)?.label || "the project";
      const parts = [`${r.updated} assigned to ${name}`];
      if (r.unchanged) parts.push(`${r.unchanged} already there`);
      if (r.skipped?.length) parts.push(`${r.skipped.length} skipped (no Edit permission)`);
      toast.success(parts.join(" · "));
      setSelected(new Set());
      setBulkProject("");
      refresh();
    },
    onError: (e: any) => toast.error(errMsg(e, "Could not assign the credentials")),
  });

  // A click on the row (not on a button, link or checkbox) opens the view.
  const openViewFromRow = (e: React.MouseEvent, r: Row) => {
    if ((e.target as HTMLElement).closest("button, a, input, label, [role='checkbox']")) return;
    setViewing(r);
  };

  return (
    <div className="space-y-4">
      {options && options.encryption === false && can.admin && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{tr("Passwords are being saved without encryption: the server has no INTEGRATION_ENCRYPTION_KEY. Add it to the backend .env and restart.")}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={tr("Search credentials...")}
            className="pl-10 h-9"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <RuleFilter
          moduleKey={filterKey}
          fields={filterFields}
          value={ruleFilter}
          onChange={(v) => { setRuleFilter(v); setPage(1); }}
          dateFilter={projectId ? { value: dateFilter, onChange: (v) => { setDateFilter(v); setPage(1); }, field: "Last updated" } : undefined}
        />
        <Select value={pageSize} onValueChange={(v) => { setPageSize(v); setPage(1); }}>
          <SelectTrigger className="w-[80px] h-9" aria-label={tr("Rows per page")}><SelectValue /></SelectTrigger>
          <SelectContent>
            {["10", "25", "50", "100", "All"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          {!embedded && can.create && (
            <ImportDialog
              title="Import Credentials"
              triggerLabel="Import"
              columns={CREDENTIAL_IMPORT_COLUMNS}
              onData={(rows) => importMutation.mutate(rows)}
              loading={importMutation.isPending}
              templateFilename="credentials_sample_import.xlsx"
              sheetName="Credentials"
              sampleChooser={false}
              mappingNote="Customer / Project must match an existing name. Who Can See: Everyone, Admins only or Only me (share with selected staff after import). Same title + username + link as an existing credential is skipped."
            />
          )}
          {!embedded && can.admin && (
            <Button variant="outline" className="gap-2 h-9" onClick={() => { setExportPasswords(false); setExportOpen(true); }}>
              <Download className="h-4 w-4" /> {tr("Export")}
            </Button>
          )}
          {can.create && (
            <Button onClick={openCreate} className="gap-2 h-9">
              <Plus className="h-4 w-4" /> {tr("New Credential")}
            </Button>
          )}
        </div>
      </div>

      {canBulk && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2" data-testid="cred-bulk-bar">
          <span className="text-sm font-semibold">{selected.size} {tr("selected")}</span>
          <div className="w-[260px]">
            <SearchableSelect options={projectOptions} value={bulkProject} onValueChange={setBulkProject} placeholder={tr("Choose project")} />
          </div>
          <Button size="sm" className="gap-2" disabled={!bulkProject || bulkMutation.isPending} onClick={() => bulkMutation.mutate()}>
            <FolderKanban className="h-4 w-4" /> {bulkMutation.isPending ? tr("Assigning...") : tr("Assign to project")}
          </Button>
          <Button size="sm" variant="ghost" className="gap-1" onClick={() => setSelected(new Set())}>
            <X className="h-4 w-4" /> {tr("Clear")}
          </Button>
        </div>
      )}

      <div className="rounded-lg border border-border/50 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              {canBulk && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label={tr("Select all on this page")}
                    checked={allOnPage}
                    disabled={editableOnPage.length === 0}
                    onCheckedChange={(v) => toggleAllOnPage(!!v)}
                  />
                </TableHead>
              )}
              <TableHead>{tr("Title")}</TableHead>
              <TableHead>{tr("Type")}</TableHead>
              {!embedded && <TableHead>{tr("Linked to")}</TableHead>}
              <TableHead>{tr("Username")}</TableHead>
              <TableHead>{tr("Password")}</TableHead>
              <TableHead>{tr("Who can see")}</TableHead>
              <TableHead>{tr("Updated")}</TableHead>
              <TableHead className={STICKY_ACTION_HEAD}>{tr("Actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableEmpty colSpan={colSpan}>{tr("Loading...")}</TableEmpty>
            ) : error ? (
              <TableEmpty colSpan={colSpan}>{errMsg(error, "Could not load credentials")}</TableEmpty>
            ) : pageRows.length === 0 ? (
              <TableEmpty colSpan={colSpan}>{tr("No credentials found.")}</TableEmpty>
            ) : (
              pageRows.map((r) => (
                <TableRow key={r._id} className="cursor-pointer" onClick={(e) => openViewFromRow(e, r)} data-testid={`cred-row-${r._id}`}>
                  {canBulk && (
                    <TableCell className="w-10">
                      <Checkbox
                        aria-label={`Select ${r.title}`}
                        checked={selected.has(r._id)}
                        disabled={!r.can_edit}
                        onCheckedChange={(v) => toggleOne(r._id, !!v)}
                      />
                    </TableCell>
                  )}
                  <TableCell>
                    <div className="flex items-center gap-2 font-medium">
                      <KeyRound className="h-4 w-4 text-primary shrink-0" />
                      <button type="button" className="text-left hover:text-primary hover:underline" onClick={() => setViewing(r)}>{r.title}</button>
                      {r.url && (
                        <a href={/^https?:\/\//i.test(r.url) ? r.url : `https://${r.url}`} target="_blank" rel="noopener noreferrer"
                          className="text-muted-foreground hover:text-primary" title={r.url}>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                    {(r.host || r.port) && (
                      <div className="text-xs text-muted-foreground mt-0.5">{r.host}{r.port ? `:${r.port}` : ""}</div>
                    )}
                  </TableCell>
                  <TableCell><Badge variant="secondary">{CATEGORY_LABEL[r.category] || r.category}</Badge></TableCell>
                  {!embedded && <TableCell className="text-sm">{linkText(r)}</TableCell>}
                  <TableCell>
                    {r.username ? (
                      <div className="flex items-center gap-1">
                        <span className="text-sm">{r.username}</span>
                        <Button variant="ghost" size="icon" className="h-7 w-7" title="Copy username" onClick={() => copyText(r.username, "Username")}>
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    {!r.has_password ? (r.has_card ? null : <span className="text-muted-foreground">—</span>) : (
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-sm" data-testid={`pw-${r._id}`}>
                          {revealed[r._id] !== undefined ? revealed[r._id] : "••••••••"}
                        </span>
                        {r.can_view_password && (
                          <>
                            <Button variant="ghost" size="icon" className="h-7 w-7" title={revealed[r._id] !== undefined ? "Hide password" : "Show password"} onClick={() => reveal(r)}>
                              {revealed[r._id] !== undefined ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7" title="Copy password" onClick={() => copyPassword(r)}>
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                    {r.has_card && (
                      <div className="mt-0.5 space-y-0.5" data-testid={`card-${r._id}`}>
                        <div className="flex items-center gap-1">
                          <CreditCard className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span className="font-mono text-sm">
                            {revealedCard[r._id] ? formatCardNumber(revealedCard[r._id].number) : `${r.card_brand || "Card"} •••• ${r.card_last4}`}
                          </span>
                          {r.can_view_password && (
                            <>
                              <Button variant="ghost" size="icon" className="h-7 w-7" title={revealedCard[r._id] ? "Hide card" : "Show card"} onClick={() => revealCard(r)}>
                                {revealedCard[r._id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7" title="Copy card number" onClick={() => copyCardNumber(r)}>
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground" data-testid={`card-info-${r._id}`}>
                          {tr("Exp")} {revealedCard[r._id]?.expiry || r.card_expiry}
                          {revealedCard[r._id]?.cvv ? ` · CVV ${revealedCard[r._id].cvv}` : ""}
                          {revealedCard[r._id]?.holder ? ` · ${revealedCard[r._id].holder}` : ""}
                        </div>
                        {cardBadge(r.card_status, r.card_expiry) && (
                          <div className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                            r.card_status === "expired" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                          }`}>
                            <AlarmClock className="h-3 w-3" /> {cardBadge(r.card_status, r.card_expiry)}
                          </div>
                        )}
                      </div>
                    )}
                    {expiryText(r.expiry_status, r.expires_at) && (
                      <div
                        data-testid={`expiry-${r._id}`}
                        className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          r.expiry_status === "expired" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        <AlarmClock className="h-3 w-3" /> {expiryText(r.expiry_status, r.expires_at)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {r.visibility === "selected" ? (
                      <span className="inline-flex items-center gap-1" title={(r.shared_with || []).map((x) => x.name).join(", ")}>
                        <Users className="h-3.5 w-3.5 text-muted-foreground" /> {sharedText(r)}
                      </span>
                    ) : (VISIBILITY_LABEL[r.visibility] || r.visibility)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {r.updatedAt ? format(new Date(r.updatedAt), "dd MMM yyyy") : ""}
                    {r.created_by?.name && <div>by {r.created_by.name}</div>}
                  </TableCell>
                  <TableCell className={STICKY_ACTION_CELL}>
                    <div className="flex items-center justify-end gap-1">
                      {r.has_totp && r.can_view_password && (
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600" title="2FA code" onClick={() => openOtp(r)}>
                          <ShieldCheck className="h-4 w-4" />
                        </Button>
                      )}
                      {(r.can_edit || (r.file_count || 0) > 0) && (
                        <Button variant="ghost" size="icon" className="relative h-8 w-8" title="Files" onClick={() => setFilesFor(r)}>
                          <Paperclip className="h-4 w-4" />
                          {(r.file_count || 0) > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 rounded-full bg-primary px-1 text-[9px] font-bold leading-4 text-primary-foreground" data-testid={`files-${r._id}`}>
                              {r.file_count}
                            </span>
                          )}
                        </Button>
                      )}
                      {(can.admin || r.can_edit) && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" title="History" onClick={() => openHistory(r)}>
                          <History className="h-4 w-4" />
                        </Button>
                      )}
                      {r.can_edit && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" title="Edit" onClick={() => openEdit(r)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {r.can_delete && (
                        <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-red-600" title="Delete" onClick={() => handleDelete(r)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <TablePagination page={currentPage} pageSize={size} total={filtered.length} onPageChange={setPage} />
      </div>

      {/* View (read-only): what the list shows, on one card */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-lg" data-testid="cred-view">
          {viewing && (() => {
            const r = rows.find((x) => x._id === viewing._id) || viewing;
            const line = (label: string, value: React.ReactNode) => (
              <div className="grid grid-cols-[130px_1fr] gap-3 py-1.5 border-b border-border/40 last:border-0">
                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                <div className="text-sm break-all">{value || <span className="text-muted-foreground">—</span>}</div>
              </div>
            );
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-primary" /> {r.title}
                  </DialogTitle>
                </DialogHeader>
                <div className="py-1">
                  {line(tr("Type"), <Badge variant="secondary">{CATEGORY_LABEL[r.category] || r.category}</Badge>)}
                  {line(tr("Linked to"), linkText(r))}
                  {line(tr("Login link"), r.url ? (
                    <a href={/^https?:\/\//i.test(r.url) ? r.url : `https://${r.url}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                      {r.url} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null)}
                  {(r.host || r.port) && line(tr("Host / server"), `${r.host}${r.port ? `:${r.port}` : ""}`)}
                  {line(tr("Username"), r.username ? (
                    <span className="inline-flex items-center gap-1">
                      {r.username}
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="Copy username" onClick={() => copyText(r.username, "Username")}>
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                  ) : null)}
                  {r.has_password && line(tr("Password"), (
                    <span className="inline-flex items-center gap-1">
                      <span className="font-mono">{revealed[r._id] !== undefined ? revealed[r._id] : "••••••••"}</span>
                      {r.can_view_password && (
                        <>
                          <Button variant="ghost" size="icon" className="h-7 w-7" title={revealed[r._id] !== undefined ? "Hide password" : "Show password"} onClick={() => reveal(r)}>
                            {revealed[r._id] !== undefined ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" title="Copy password" onClick={() => copyPassword(r)}>
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </span>
                  ))}
                  {r.has_card && line(tr("Card"), `${r.card_brand || "Card"} •••• ${r.card_last4} · ${tr("Exp")} ${r.card_expiry}`)}
                  {line(tr("Who can see"), r.visibility === "selected" ? (r.shared_with || []).map((x) => x.name).join(", ") || VISIBILITY_LABEL.selected : (VISIBILITY_LABEL[r.visibility] || r.visibility))}
                  {line(tr("Change password"), rotateLabel(r.rotate_days || 0) + (expiryText(r.expiry_status, r.expires_at) ? ` · ${expiryText(r.expiry_status, r.expires_at)}` : ""))}
                  {line(tr("Updated"), `${r.updatedAt ? format(new Date(r.updatedAt), "dd MMM yyyy") : ""}${r.created_by?.name ? ` · added by ${r.created_by.name}` : ""}`)}
                </div>
                <DialogFooter className="flex-wrap gap-2 sm:justify-start">
                  {r.has_totp && r.can_view_password && (
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => { setViewing(null); openOtp(r); }}><ShieldCheck className="h-4 w-4" /> {tr("2FA code")}</Button>
                  )}
                  {(r.can_edit || (r.file_count || 0) > 0) && (
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => { setViewing(null); setFilesFor(r); }}><Paperclip className="h-4 w-4" /> {tr("Files")}{r.file_count ? ` (${r.file_count})` : ""}</Button>
                  )}
                  {(can.admin || r.can_edit) && (
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => { setViewing(null); openHistory(r); }}><History className="h-4 w-4" /> {tr("History")}</Button>
                  )}
                  {r.can_edit && (
                    <Button size="sm" className="gap-1" onClick={() => { setViewing(null); openEdit(r); }}><Pencil className="h-4 w-4" /> {tr("Edit")}</Button>
                  )}
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Add / Edit */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Credential" : "New Credential"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-2">
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="cred-title">{tr("Title *")}</Label>
              <Input id="cred-title" value={form.title} maxLength={150} placeholder={tr("e.g. ABC Client – cPanel")} onChange={(e) => set("title", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{tr("Type")}</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger aria-label={tr("Type")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CREDENTIAL_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{tr("Who can see")}</Label>
              <Select value={form.visibility} onValueChange={(v) => set("visibility", v)}>
                <SelectTrigger aria-label={tr("Who can see")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {VISIBILITY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {form.visibility === "selected" && (
              <div className="md:col-span-2 space-y-1.5" data-testid="share-with">
                <Label>{tr("Share with *")}</Label>
                <SearchableSelect
                  multiple
                  options={staffOptions}
                  value={form.shared_with}
                  onValueChange={(v: string[]) => setForm((f) => ({ ...f, shared_with: v }))}
                  placeholder={tr("Choose staff")}
                />
                <p className="text-xs text-muted-foreground">
                  {tr("Only you, these staff and admins can see it. They can open the password and get a notification.")}
                </p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{tr("Change password")}</Label>
              <Select value={form.rotate_days} onValueChange={(v) => set("rotate_days", v)}>
                <SelectTrigger aria-label={tr("Change password every")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {rotateChoices.map((d) => <SelectItem key={d} value={String(d)}>{rotateLabel(d)}</SelectItem>)}
                </SelectContent>
              </Select>
              {Number(form.rotate_days) > 0 && (
                <p className="text-xs text-muted-foreground">{tr("A reminder comes 7 days before and on the day it is due.")}</p>
              )}
            </div>
            {!projectId && (
              <div className="space-y-1.5">
                <Label>{tr("Linked to")}</Label>
                <Select value={form.link_type} onValueChange={(v) => set("link_type", v)}>
                  <SelectTrigger aria-label={tr("Linked to")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {!clientId && <SelectItem value="internal">{tr("Internal (our company)")}</SelectItem>}
                    <SelectItem value="customer">{tr("Customer")}</SelectItem>
                    <SelectItem value="project">{tr("Project")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {!projectId && form.link_type === "customer" && !clientId && (
              <div className="space-y-1.5">
                <Label>{tr("Customer *")}</Label>
                <SearchableSelect options={clientOptions} value={form.client} onValueChange={(v) => set("client", v)} placeholder={tr("Choose customer")} />
              </div>
            )}
            {!projectId && form.link_type === "project" && (
              <div className="space-y-1.5">
                <Label>{tr("Project *")}</Label>
                <SearchableSelect options={projectOptions} value={form.project} onValueChange={(v) => set("project", v)} placeholder={tr("Choose project")} />
              </div>
            )}
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="cred-url">{tr("Login link")}</Label>
              <Input id="cred-url" value={form.url} placeholder="https://..." onChange={(e) => set("url", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-user">{tr("Username / Email")}</Label>
              <Input id="cred-user" value={form.username} autoComplete="off" onChange={(e) => set("username", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-pass">{tr("Password")}</Label>
              <div className="flex gap-1">
                <Input
                  id="cred-pass"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={form.password}
                  placeholder={editing && !secretLoaded ? "Leave blank to keep the current one" : ""}
                  onChange={(e) => set("password", e.target.value)}
                />
                <Button type="button" variant="outline" size="icon" title={showPassword ? "Hide" : "Show"} onClick={() => setShowPassword((s) => !s)}>
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                <Button type="button" variant="outline" size="icon" title="Generate a strong password"
                  onClick={() => { set("password", generatePassword()); setShowPassword(true); }}>
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {form.category === "card" || cardOpen ? (
              <div className="md:col-span-2 rounded-lg border bg-muted/20 p-3 space-y-3" data-testid="card-section">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <CreditCard className="h-4 w-4" /> {tr("Card details")}
                  {cardBrandOf(form.card_number) && <Badge variant="secondary">{cardBrandOf(form.card_number)}</Badge>}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="md:col-span-2 space-y-1.5">
                    <Label htmlFor="cred-card-holder">{tr("Name on card")}</Label>
                    <Input id="cred-card-holder" value={form.card_holder} maxLength={100} autoComplete="off"
                      placeholder={editing?.has_card && !secretLoaded ? "Saved – type only to replace the card" : "e.g. RAVI SHAH"}
                      onChange={(e) => set("card_holder", e.target.value)} />
                  </div>
                  <div className="md:col-span-2 space-y-1.5">
                    <Label htmlFor="cred-card-number">{tr("Card number")}</Label>
                    <Input id="cred-card-number" value={form.card_number} inputMode="numeric" autoComplete="off" className="font-mono"
                      placeholder={editing?.has_card && !secretLoaded ? `Saved: ${editing.card_brand || "Card"} •••• ${editing.card_last4}` : "1234 5678 9012 3456"}
                      onChange={(e) => set("card_number", formatCardNumber(e.target.value))} />
                    {cardDigits(form.card_number).length >= 12 && !luhnOk(form.card_number) && (
                      <p className="text-xs text-red-600">{tr("This card number doesn't look right – please check the digits.")}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cred-card-expiry">{tr("Expiry (MM/YY)")}</Label>
                    <Input id="cred-card-expiry" value={form.card_expiry} inputMode="numeric" placeholder="08/28" autoComplete="off"
                      onChange={(e) => set("card_expiry", formatExpiryInput(e.target.value))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cred-card-cvv">{tr("CVV")}</Label>
                    <div className="flex gap-1">
                      <Input id="cred-card-cvv" type={showCvv ? "text" : "password"} value={form.card_cvv} inputMode="numeric" maxLength={4}
                        autoComplete="new-password" placeholder={editing?.has_card && !secretLoaded ? "Hidden" : "123"}
                        onChange={(e) => set("card_cvv", e.target.value.replace(/\D/g, "").slice(0, 4))} />
                      <Button type="button" variant="outline" size="icon" title={showCvv ? "Hide CVV" : "Show CVV"} onClick={() => setShowCvv((v) => !v)}>
                        {showCvv ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Saved encrypted. The list shows only the last 4 digits; opening the full card is written in History.
                  {editing?.has_card && secretLoaded ? " Empty all card boxes to remove the card." : ""}
                </p>
              </div>
            ) : (
              <div className="md:col-span-2">
                <Button type="button" variant="link" className="h-auto p-0 text-xs gap-1" onClick={() => setCardOpen(true)}>
                  <CreditCard className="h-3.5 w-3.5" /> {tr("Add card details (name, number, expiry, CVV)")}
                </Button>
              </div>
            )}
            {form.category !== "card" && (<>
            <div className="space-y-1.5">
              <Label htmlFor="cred-host">{tr("Host / Server")}</Label>
              <Input id="cred-host" value={form.host} placeholder="e.g. 103.21.10.5" onChange={(e) => set("host", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-port">{tr("Port")}</Label>
              <Input id="cred-port" value={form.port} inputMode="numeric" placeholder="e.g. 22" onChange={(e) => set("port", e.target.value.replace(/\D/g, "").slice(0, 5))} />
            </div>
            </>)}
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="cred-notes">{tr("Notes (saved encrypted)")}</Label>
              <Textarea
                id="cred-notes"
                rows={3}
                value={form.notes}
                placeholder={editing && !secretLoaded ? "Hidden – type here only to replace the notes" : "Database name, 2FA backup codes, etc."}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="cred-totp">{tr("2FA setup key (optional)")}</Label>
              <Input
                id="cred-totp"
                value={form.totp}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  editing && !secretLoaded
                    ? (editing.has_totp ? "Saved – type a new key only to replace it" : "Key or otpauth:// link")
                    : "e.g. JBSW Y3DP EHPK 3PXP or otpauth://totp/..."
                }
                onChange={(e) => set("totp", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {tr("The key shown under the QR code when 2FA is turned on (\"can't scan? enter this key\"). The CRM then shows the 6-digit code, like Google Authenticator. Clear it to remove 2FA.")}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>{tr("Cancel")}</Button>
            <Button onClick={submit} disabled={saveMutation.isPending}>{saveMutation.isPending ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History */}
      <Dialog open={!!historyFor} onOpenChange={(o) => !o && setHistoryFor(null)}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tr("History –")} {historyFor?.title}</DialogTitle>
          </DialogHeader>
          {historyFor?.can_view_password && historyFor?.has_password && (
            <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{tr("Old passwords")}</span>
                {oldPasswords === null ? (
                  <Button size="sm" variant="outline" onClick={loadOldPasswords} disabled={oldLoading}>
                    {oldLoading ? "Opening..." : "Show old passwords"}
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setOldPasswords(null)}>{tr("Hide")}</Button>
                )}
              </div>
              {oldPasswords !== null && (
                oldPasswords.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{tr("No older passwords yet (they are kept from now on, last 10).")}</p>
                ) : (
                  <ul className="divide-y" data-testid="old-passwords">
                    {oldPasswords.map((h: any, i: number) => (
                      <li key={i} className="py-1.5 flex items-center justify-between gap-3 text-sm">
                        <div className="min-w-0">
                          <span className="font-mono break-all">{h.password ?? "(can't be read)"}</span>
                          <div className="text-xs text-muted-foreground">
                            {h.set_at ? `Used ${format(new Date(h.set_at), "dd MMM yyyy")}` : "Used"}
                            {h.replaced_at ? ` – ${format(new Date(h.replaced_at), "dd MMM yyyy")}` : ""}
                            {h.replaced_by_name ? `, changed by ${h.replaced_by_name}` : ""}
                          </div>
                        </div>
                        {h.password && (
                          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Copy old password" onClick={() => copyText(h.password, "Old password")}>
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )
              )}
            </div>
          )}
          {historyLoading ? (
            <p className="text-sm text-muted-foreground">{tr("Loading...")}</p>
          ) : history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr("No history yet.")}</p>
          ) : (
            <ul className="divide-y">
              {history.map((l: any) => (
                <li key={l._id} className="py-2 text-sm flex justify-between gap-4">
                  <div>
                    <span className="font-medium">{l.staff_name || "Someone"}</span>{" "}
                    <span>{ACTION_LABEL[l.action] || l.action}</span>
                    {l.details && <div className="text-xs text-muted-foreground">{l.details}</div>}
                  </div>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">{format(new Date(l.createdAt), "dd MMM yyyy, hh:mm a")}</span>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      {/* 2FA code */}
      <Dialog open={!!otpFor} onOpenChange={(o) => { if (!o) { setOtpFor(null); setOtp(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("2FA code –")} {otpFor?.title}</DialogTitle>
          </DialogHeader>
          {otpError ? (
            <p className="text-sm text-red-600">{otpError}</p>
          ) : !otp ? (
            <p className="text-sm text-muted-foreground">{tr("Loading...")}</p>
          ) : (
            <div className="space-y-3 text-center">
              {(otp.issuer || otp.account) && (
                <p className="text-xs text-muted-foreground">{[otp.issuer, otp.account].filter(Boolean).join(" – ")}</p>
              )}
              <div className="flex items-center justify-center gap-2">
                <span className="font-mono text-3xl font-bold tracking-[0.25em]" data-testid="otp-code">
                  {otp.code.length === 6 ? `${otp.code.slice(0, 3)} ${otp.code.slice(3)}` : otp.code}
                </span>
                <Button variant="ghost" size="icon" title="Copy code" onClick={() => copyText(otp.code, "Code")}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded bg-muted">
                <div
                  className={`h-full transition-all ${otpLeft <= 5 ? "bg-red-500" : "bg-emerald-500"}`}
                  style={{ width: `${Math.max(0, Math.min(100, (otpLeft / (otp.period || 30)) * 100))}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground" data-testid="otp-left">{tr("New code in")} {Math.max(0, otpLeft)} s</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Files */}
      <Dialog open={!!filesFor} onOpenChange={(o) => !o && setFilesFor(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{tr("Files –")} {filesFor?.title}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            {tr("Key files, certificates, licence files. Saved encrypted, 1 MB each, up to 5 files. Downloads are logged.")}
          </p>
          {filesLoading ? (
            <p className="text-sm text-muted-foreground">{tr("Loading...")}</p>
          ) : files.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr("No files yet.")}</p>
          ) : (
            <ul className="divide-y rounded-md border" data-testid="cred-files">
              {files.map((f: any) => (
                <li key={f._id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{f.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {fileSize(f.size)}{f.uploaded_by_name ? ` · ${f.uploaded_by_name}` : ""}{f.createdAt ? ` · ${format(new Date(f.createdAt), "dd MMM yyyy")}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {filesFor?.can_view_password && (
                      <Button variant="ghost" size="icon" className="h-7 w-7" title={`Download ${f.name}`} onClick={() => downloadFile(f)}>
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {filesFor?.can_edit && (
                      <Button variant="ghost" size="icon" className="h-7 w-7 hover:text-red-600" title={`Remove ${f.name}`} onClick={() => removeFile(f)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {filesFor?.can_edit && (
            <DialogFooter>
              <input
                ref={fileInput}
                type="file"
                multiple
                className="hidden"
                data-testid="cred-file-input"
                onChange={(e) => uploadFiles(e.target.files)}
              />
              <Button className="gap-2" disabled={uploading || files.length >= 5} onClick={() => fileInput.current?.click()}>
                <Upload className="h-4 w-4" /> {uploading ? "Uploading..." : files.length >= 5 ? "5 files max" : "Add file"}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Export */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{tr("Export credentials to Excel")}</DialogTitle>
          </DialogHeader>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={exportPasswords} onChange={(e) => setExportPasswords(e.target.checked)} />
            <span>{tr("Include passwords, notes and 2FA keys")}</span>
          </label>
          {exportPasswords && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{tr("The file will not be encrypted. Anyone who gets it can read every password. Keep it safe and delete it after use. The export is written in every credential's history.")}</span>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>{tr("Cancel")}</Button>
            <Button onClick={runExport} disabled={exporting} className="gap-2">
              <Download className="h-4 w-4" /> {exporting ? "Exporting..." : "Download Excel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import result with errors */}
      <Dialog open={!!importResult} onOpenChange={(o) => !o && setImportResult(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{tr("Import result")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm font-medium">{importResult?.message}</p>
          <ul className="divide-y text-sm" data-testid="import-errors">
            {(importResult?.errors || []).map((e, i) => (
              <li key={i} className="py-1.5">
                <span className="font-medium">{tr("Row")} {e.row}{e.title ? ` (${e.title})` : ""}:</span> {e.message}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export const CREDENTIAL_ACTION_LABEL = ACTION_LABEL;
