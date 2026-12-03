// Credentials table + Add/Edit form + History, used by the Credentials page,
// the customer "Vault" tab (clientId) and the project "Credentials" tab
// (projectId). Passwords are never in the list: 👁 / copy fetch one entry's
// password from the server, which logs who opened or copied it.
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Copy, Eye, EyeOff, ExternalLink, History, KeyRound, Pencil, Plus, RefreshCw, Search, ShieldAlert, Trash2,
} from "lucide-react";
import { credentialService } from "@/api/services/credential.service";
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
  { value: "wifi", label: "Wi-Fi" },
  { value: "software", label: "Software / licence" },
  { value: "other", label: "Other" },
];
const CATEGORY_LABEL = Object.fromEntries(CREDENTIAL_CATEGORIES.map((c) => [c.value, c.label]));

const VISIBILITY_OPTIONS = [
  { value: "all_staff", label: "Everyone with access" },
  { value: "admins", label: "Admins only (password)" },
  { value: "self", label: "Only me" },
];
const VISIBILITY_LABEL: Record<string, string> = { all_staff: "Everyone", admins: "Admins only", self: "Only me" };

const ACTION_LABEL: Record<string, string> = {
  created: "Added", updated: "Changed", viewed: "Opened password", copied: "Copied password", deleted: "Deleted",
};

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
  has_password: boolean; has_notes: boolean; updatedAt: string; created_by: { name: string } | null;
  can_view_password: boolean; can_edit: boolean; can_delete: boolean;
};

type Form = {
  title: string; category: string; link_type: string; client: string; project: string;
  url: string; username: string; password: string; host: string; port: string; notes: string; visibility: string;
};

const emptyForm = (clientId?: string, projectId?: string): Form => ({
  title: "", category: "other",
  link_type: projectId ? "project" : clientId ? "customer" : "internal",
  client: clientId || "", project: projectId || "",
  url: "", username: "", password: "", host: "", port: "", notes: "", visibility: "all_staff",
});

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
  const [category, setCategory] = useState("all");
  const [linkType, setLinkType] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState("25");
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [form, setForm] = useState<Form>(emptyForm(clientId, projectId));
  const [secretLoaded, setSecretLoaded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [historyFor, setHistoryFor] = useState<Row | null>(null);

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const params = { client: clientId, project: projectId };
  const { data: rows = [], isLoading, error } = useQuery<Row[]>({
    queryKey: ["credentials", params],
    queryFn: () => credentialService.list(params),
  });
  const { data: options } = useQuery<any>({ queryKey: ["credentials-options"], queryFn: credentialService.options });
  const can = options?.can || {};

  const { data: history = [], isLoading: historyLoading } = useQuery<any[]>({
    queryKey: ["credential-logs", historyFor?._id],
    queryFn: () => credentialService.logs(historyFor!._id),
    enabled: !!historyFor,
  });

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return rows.filter((r) =>
      (category === "all" || r.category === category) &&
      (linkType === "all" || r.link_type === linkType) &&
      (!s || [r.title, r.username, r.url, r.host, r.client?.company, r.project?.name].some((v) => (v || "").toLowerCase().includes(s))),
    );
  }, [rows, search, category, linkType]);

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
    onSuccess: () => { toast.success("Credential deleted"); refresh(); },
    onError: (e: any) => toast.error(errMsg(e, "Could not delete the credential")),
  });

  const hide = (id: string) => {
    clearTimeout(timers.current[id]);
    setRevealed((p) => { const n = { ...p }; delete n[id]; return n; });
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
      toast.error("Could not copy (the browser blocked the clipboard)");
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
    setFormOpen(true);
  };

  const openEdit = async (r: Row) => {
    setEditing(r);
    setShowPassword(false);
    setForm({
      title: r.title, category: r.category, link_type: r.link_type,
      client: r.client?._id || "", project: r.project?._id || "",
      url: r.url, username: r.username, password: "", host: r.host, port: r.port, notes: "", visibility: r.visibility,
    });
    setSecretLoaded(false);
    setFormOpen(true);
    if (r.can_view_password) {
      try {
        const s = await credentialService.getSecret(r._id, "edit");
        setForm((f) => ({ ...f, password: s.password || "", notes: s.notes || "" }));
        setSecretLoaded(true);
      } catch {
        /* keep the "leave blank to keep" mode */
      }
    }
  };

  const submit = () => {
    if (!form.title.trim()) return toast.error("Title is required");
    if (form.link_type === "customer" && !form.client) return toast.error("Choose the customer");
    if (form.link_type === "project" && !form.project) return toast.error("Choose the project");
    const body: any = {
      title: form.title, category: form.category, link_type: form.link_type, url: form.url, username: form.username,
      host: form.host, port: form.port, visibility: form.visibility,
    };
    if (form.link_type === "customer") body.client = form.client;
    if (form.link_type === "project") body.project = form.project;
    // Editing without the password loaded: an empty box means "keep it".
    if (secretLoaded || form.password) body.password = form.password;
    if (secretLoaded || form.notes) body.notes = form.notes;
    saveMutation.mutate(body);
  };

  const handleDelete = (r: Row) => {
    if (confirm(`Delete "${r.title}"? This cannot be undone.`)) deleteMutation.mutate(r._id);
  };

  const clientOptions = (options?.clients || []).map((c: any) => ({ value: c._id, label: c.company }));
  const projectOptions = (options?.projects || [])
    .filter((p: any) => !clientId || String(p.client) === String(clientId))
    .map((p: any) => ({ value: p._id, label: p.name }));
  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const colSpan = embedded ? 7 : 8;

  return (
    <div className="space-y-4">
      {options && options.encryption === false && can.admin && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Passwords are being saved without encryption: the server has no INTEGRATION_ENCRYPTION_KEY. Add it to the backend .env and restart.</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search credentials..."
            className="pl-10 h-9"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <Select value={category} onValueChange={(v) => { setCategory(v); setPage(1); }}>
          <SelectTrigger className="w-[190px] h-9" aria-label="Type filter"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {CREDENTIAL_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {!embedded && (
          <Select value={linkType} onValueChange={(v) => { setLinkType(v); setPage(1); }}>
            <SelectTrigger className="w-[160px] h-9" aria-label="Linked to filter"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All links</SelectItem>
              <SelectItem value="internal">Internal</SelectItem>
              <SelectItem value="customer">Customers</SelectItem>
              <SelectItem value="project">Projects</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Select value={pageSize} onValueChange={(v) => { setPageSize(v); setPage(1); }}>
          <SelectTrigger className="w-[80px] h-9" aria-label="Rows per page"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["10", "25", "50", "100", "All"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="ml-auto">
          {can.create && (
            <Button onClick={openCreate} className="gap-2 h-9">
              <Plus className="h-4 w-4" /> New Credential
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border/50 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Type</TableHead>
              {!embedded && <TableHead>Linked to</TableHead>}
              <TableHead>Username</TableHead>
              <TableHead>Password</TableHead>
              <TableHead>Who can see</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className={STICKY_ACTION_HEAD}>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableEmpty colSpan={colSpan}>Loading...</TableEmpty>
            ) : error ? (
              <TableEmpty colSpan={colSpan}>{errMsg(error, "Could not load credentials")}</TableEmpty>
            ) : pageRows.length === 0 ? (
              <TableEmpty colSpan={colSpan}>No credentials found.</TableEmpty>
            ) : (
              pageRows.map((r) => (
                <TableRow key={r._id}>
                  <TableCell>
                    <div className="flex items-center gap-2 font-medium">
                      <KeyRound className="h-4 w-4 text-primary shrink-0" />
                      <span>{r.title}</span>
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
                    {!r.has_password ? <span className="text-muted-foreground">—</span> : (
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
                  </TableCell>
                  <TableCell className="text-sm">{VISIBILITY_LABEL[r.visibility] || r.visibility}</TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {r.updatedAt ? format(new Date(r.updatedAt), "dd MMM yyyy") : ""}
                    {r.created_by?.name && <div>by {r.created_by.name}</div>}
                  </TableCell>
                  <TableCell className={STICKY_ACTION_CELL}>
                    <div className="flex items-center justify-end gap-1">
                      {(can.admin || r.can_edit) && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" title="History" onClick={() => setHistoryFor(r)}>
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

      {/* Add / Edit */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Credential" : "New Credential"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-2">
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="cred-title">Title *</Label>
              <Input id="cred-title" value={form.title} maxLength={150} placeholder="e.g. ABC Client – cPanel" onChange={(e) => set("title", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CREDENTIAL_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Who can see</Label>
              <Select value={form.visibility} onValueChange={(v) => set("visibility", v)}>
                <SelectTrigger aria-label="Who can see"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {VISIBILITY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {!projectId && (
              <div className="space-y-1.5">
                <Label>Linked to</Label>
                <Select value={form.link_type} onValueChange={(v) => set("link_type", v)}>
                  <SelectTrigger aria-label="Linked to"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {!clientId && <SelectItem value="internal">Internal (our company)</SelectItem>}
                    <SelectItem value="customer">Customer</SelectItem>
                    <SelectItem value="project">Project</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {!projectId && form.link_type === "customer" && !clientId && (
              <div className="space-y-1.5">
                <Label>Customer *</Label>
                <SearchableSelect options={clientOptions} value={form.client} onValueChange={(v) => set("client", v)} placeholder="Choose customer" />
              </div>
            )}
            {!projectId && form.link_type === "project" && (
              <div className="space-y-1.5">
                <Label>Project *</Label>
                <SearchableSelect options={projectOptions} value={form.project} onValueChange={(v) => set("project", v)} placeholder="Choose project" />
              </div>
            )}
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="cred-url">Login link</Label>
              <Input id="cred-url" value={form.url} placeholder="https://..." onChange={(e) => set("url", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-user">Username / Email</Label>
              <Input id="cred-user" value={form.username} autoComplete="off" onChange={(e) => set("username", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-pass">Password</Label>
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
            <div className="space-y-1.5">
              <Label htmlFor="cred-host">Host / Server</Label>
              <Input id="cred-host" value={form.host} placeholder="e.g. 103.21.10.5" onChange={(e) => set("host", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cred-port">Port</Label>
              <Input id="cred-port" value={form.port} inputMode="numeric" placeholder="e.g. 22" onChange={(e) => set("port", e.target.value.replace(/\D/g, "").slice(0, 5))} />
            </div>
            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="cred-notes">Notes (saved encrypted)</Label>
              <Textarea
                id="cred-notes"
                rows={3}
                value={form.notes}
                placeholder={editing && !secretLoaded ? "Hidden – type here only to replace the notes" : "Database name, 2FA backup codes, etc."}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={saveMutation.isPending}>{saveMutation.isPending ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History */}
      <Dialog open={!!historyFor} onOpenChange={(o) => !o && setHistoryFor(null)}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>History – {historyFor?.title}</DialogTitle>
          </DialogHeader>
          {historyLoading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No history yet.</p>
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
    </div>
  );
}

export const CREDENTIAL_ACTION_LABEL = ACTION_LABEL;
