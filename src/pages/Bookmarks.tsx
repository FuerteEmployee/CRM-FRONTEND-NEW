import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Bookmark as BookmarkIcon, Plus, Search, Star, User, Users, Building2, Clock, Trash2, UserCheck,
  FolderTree, History, Layers, X, Chrome,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { usePermissionContext } from "@/context/PermissionContext";
import { useNotificationContext } from "@/context/NotificationContext";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";
import { ALL_DATES, dateFilterDays, type DateFilterValue } from "@/lib/dateRange";
import { bookmarkService } from "@/api/services/bookmark.service";
import { BookmarkCard } from "@/components/bookmarks/BookmarkCard";
import { BookmarkFormDialog, ShareDialog, SharingValue, selectCls } from "@/components/bookmarks/BookmarkDialogs";
import { AuditPanel, CategoriesPanel } from "@/components/bookmarks/BookmarkPanels";
import { ExtensionDialog } from "@/components/bookmarks/ExtensionDialog";
import { BookmarkCategory, BookmarkItem, BookmarkOptions, BookmarkView } from "@/components/bookmarks/types";

type Tab = BookmarkView | "categories" | "history";

const VIEW_TABS: { key: BookmarkView; icon: typeof Star }[] = [
  { key: "all", icon: Layers },
  { key: "my", icon: User },
  { key: "team", icon: Users },
  { key: "company", icon: Building2 },
  { key: "shared", icon: UserCheck },
  { key: "favorites", icon: Star },
  { key: "recent", icon: Clock },
];
// Literal tr() calls so the translation script finds them.
const viewLabel = (k: string) => ({
  all: tr("All Bookmarks"), my: tr("My Bookmarks"), team: tr("Team Bookmarks"), company: tr("Company Bookmarks"),
  shared: tr("Shared With Me"), favorites: tr("Favorites"), recent: tr("Recently Added"), categories: tr("Categories"),
  trash: tr("Trash"), history: tr("History"),
} as Record<string, string>)[k] || k;
const ALL_TABS = [...VIEW_TABS.map((t) => t.key), "categories", "history", "trash"];
const PAGE_SIZE = 24;
const errMsg = (e: any) => e?.response?.data?.message || e?.message || tr("Something went wrong.");

export default function Bookmarks() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { isAdmin } = usePermissionContext();
  const { socket } = useNotificationContext();

  const initial = params.get("view") || "all";
  const [tab, setTabState] = useState<Tab>((ALL_TABS.includes(initial) ? initial : "all") as Tab);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ category_id: "", created_by: "", department: "", visibility: "", from: "", to: "", sort: "newest" });
  const [page, setPage] = useState(1);
  const [dateValue, setDateValue] = useState<DateFilterValue>(ALL_DATES); // created date → from / to
  const [ruleFilter, setRuleFilter] = useRuleFilter("bookmarks");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BookmarkItem | null>(null);
  const [sharing, setSharing] = useState<BookmarkItem | null>(null);
  const [extOpen, setExtOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: "delete" | "purge" | "all" | "category"; item?: BookmarkItem; cat?: BookmarkCategory }>(null);

  const setTab = (t: Tab) => {
    setTabState(t);
    setPage(1);
    const next = new URLSearchParams(params);
    if (t === "all") next.delete("view"); else next.set("view", t);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const id = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const isList = tab !== "categories" && tab !== "history";
  const listParams = { view: tab, q: search, page, limit: PAGE_SIZE, ...filters };

  const { data: stats } = useQuery<Record<string, number>>({ queryKey: ["bookmark-stats"], queryFn: () => bookmarkService.stats() });
  const { data: options } = useQuery<BookmarkOptions>({ queryKey: ["bookmark-options"], queryFn: () => bookmarkService.options(), staleTime: 5 * 60 * 1000 });
  const { data: categories = [] } = useQuery<BookmarkCategory[]>({ queryKey: ["bookmark-categories"], queryFn: () => bookmarkService.categories() });
  const { data: list, isLoading, isError, refetch } = useQuery({
    queryKey: ["bookmarks", listParams],
    queryFn: () => bookmarkService.list(listParams),
    enabled: isList,
    placeholderData: (prev: any) => prev,
    refetchOnWindowFocus: true,
  });
  const items: BookmarkItem[] = list?.items || [];
  const admin = Boolean(isAdmin || options?.is_admin);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["bookmarks"] });
    qc.invalidateQueries({ queryKey: ["bookmark-stats"] });
    qc.invalidateQueries({ queryKey: ["bookmark-categories"] });
  };
  // Live: someone in the company added / changed / deleted a bookmark (or the
  // Chrome extension saved one) → reload what this person may see. Several
  // changes close together cause one reload.
  useEffect(() => {
    if (!socket) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        qc.invalidateQueries({ queryKey: ["bookmarks"] });
        qc.invalidateQueries({ queryKey: ["bookmark-stats"] });
        qc.invalidateQueries({ queryKey: ["bookmark-categories"] });
        qc.invalidateQueries({ queryKey: ["bookmark-audit"] });
      }, 400);
    };
    socket.on("bookmarks:changed", onChange);
    return () => {
      socket.off("bookmarks:changed", onChange);
      if (timer) clearTimeout(timer);
    };
  }, [socket, qc]);

  const done = (title: string) => () => { refresh(); toast({ title }); };
  const failed = (title: string) => (e: any) => toast({ title, description: errMsg(e), variant: "destructive" });

  const saveMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      editing ? bookmarkService.updateBookmark(editing._id, payload) : bookmarkService.createBookmark(payload),
    onSuccess: () => { done(editing ? tr("Bookmark updated") : tr("Bookmark saved"))(); setFormOpen(false); setEditing(null); },
    onError: (e: any) => {
      if (e?.response?.status === 409) toast({ title: tr("Already saved"), description: tr("You have already saved this page."), variant: "destructive" });
      else failed(tr("Could not save the bookmark"))(e);
    },
  });
  const shareMut = useMutation({
    mutationFn: ({ id, v }: { id: string; v: SharingValue }) => bookmarkService.share(id, v),
    onSuccess: () => { done(tr("Sharing updated"))(); setSharing(null); },
    onError: failed(tr("Could not share")),
  });
  const favMut = useMutation({
    mutationFn: (b: BookmarkItem) => bookmarkService.favorite(b._id, !b.is_favorite),
    onSuccess: () => refresh(),
    onError: failed(tr("Could not update favorites")),
  });
  const deleteMut = useMutation({ mutationFn: (id: string) => bookmarkService.deleteBookmark(id), onSuccess: done(tr("Moved to Trash")), onError: failed(tr("Could not delete")) });
  const restoreMut = useMutation({ mutationFn: (id: string) => bookmarkService.restore(id), onSuccess: done(tr("Bookmark restored")), onError: failed(tr("Could not restore")) });
  const purgeMut = useMutation({ mutationFn: (id: string) => bookmarkService.purge(id), onSuccess: done(tr("Deleted forever")), onError: failed(tr("Could not delete")) });
  const deleteAllMut = useMutation({ mutationFn: () => bookmarkService.deleteAllBookmarks(), onSuccess: done(tr("All bookmarks moved to Trash")), onError: failed(tr("Could not delete")) });
  const catCreate = useMutation({ mutationFn: (d: { name: string; color: string }) => bookmarkService.createCategory(d), onSuccess: done(tr("Category added")), onError: failed(tr("Could not add the category")) });
  const catUpdate = useMutation({ mutationFn: ({ id, ...d }: { id: string; name: string; color: string }) => bookmarkService.updateCategory(id, d), onSuccess: done(tr("Category updated")), onError: failed(tr("Could not update the category")) });
  const catDelete = useMutation({ mutationFn: (id: string) => bookmarkService.deleteCategory(id), onSuccess: done(tr("Category deleted")), onError: failed(tr("Could not delete the category")) });

  const openUrl = (b: BookmarkItem) => {
    const url = b.url.trim();
    if (/^(javascript|data|vbscript|file):/i.test(url)) {
      toast({ title: tr("Blocked unsafe link"), variant: "destructive" });
      return;
    }
    if (url.startsWith("/")) navigate(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };
  const copyUrl = async (b: BookmarkItem) => {
    const full = b.url.startsWith("/") ? `${window.location.origin}${b.url}` : b.url;
    try {
      await navigator.clipboard.writeText(full);
      toast({ title: tr("URL copied") });
    } catch {
      toast({ title: tr("Could not copy"), variant: "destructive" });
    }
  };

  const cards = useMemo(() => [
    { key: "all" as Tab, label: tr("Total Bookmarks"), icon: Layers, cls: "text-blue-600 bg-blue-50" },
    { key: "my" as Tab, label: tr("My Bookmarks"), icon: User, cls: "text-slate-700 bg-slate-100" },
    { key: "team" as Tab, label: tr("Team Bookmarks"), icon: Users, cls: "text-violet-600 bg-violet-50" },
    { key: "company" as Tab, label: tr("Company Bookmarks"), icon: Building2, cls: "text-emerald-600 bg-emerald-50" },
    { key: "favorites" as Tab, label: tr("Favorites"), icon: Star, cls: "text-amber-600 bg-amber-50" },
    { key: "recent" as Tab, label: tr("Recently Added"), icon: Clock, cls: "text-sky-600 bg-sky-50" },
  ], []);

  const anyFilter = search || Object.entries(filters).some(([k, v]) => k !== "sort" && v) || !!ruleFilter?.rules.length;
  const clearFilters = () => { setSearchInput(""); setSearch(""); setFilters({ category_id: "", created_by: "", department: "", visibility: "", from: "", to: "", sort: "newest" }); setDateValue(ALL_DATES); setRuleFilter(null); setPage(1); };
  const setFilter = (k: keyof typeof filters, v: string) => { setFilters((f) => ({ ...f, [k]: v })); setPage(1); };
  // Date period from the Filter menu → the server's from / to params.
  const setDate = (v: DateFilterValue) => {
    setDateValue(v);
    const r = dateFilterDays(v);
    setFilters((f) => ({ ...f, from: r?.from || "", to: r?.to || "" }));
    setPage(1);
  };
  const extraCount = [filters.category_id, filters.created_by, filters.department, filters.visibility].filter(Boolean).length;

  // "Filter" button rules: the server still pages + filters by the menu's
  // dropdowns; rules run in the browser on the returned page.
  const bookmarkFilterFields: FilterField[] = useMemo(() => [
    { key: "title", label: tr("Title"), type: "text" },
    { key: "domain", label: tr("Website / domain"), type: "text", get: (b: BookmarkItem) => b.domain || b.url },
    { key: "url", label: tr("URL"), type: "text" },
    { key: "category_id", label: tr("Category"), type: "select", options: categories.map((c) => ({ value: c._id, label: c.name })) },
    { key: "tags", label: tr("Tags"), type: "text" },
    { key: "visibility", label: tr("Visibility"), type: "select", options: [{ value: "private", label: tr("Private") }, { value: "team", label: tr("Team") }, { value: "company", label: tr("Company") }] },
    { key: "created_by", label: tr("Saved by"), type: "select", options: (options?.staff || []).map((s) => ({ value: s._id, label: s.name })) },
    { key: "source", label: tr("Saved from"), type: "select", options: [{ value: "crm_manual", label: tr("CRM") }, { value: "chrome_extension", label: tr("Chrome extension") }, { value: "chrome_sync", label: tr("Chrome sync") }] },
    { key: "notes", label: tr("Notes"), type: "text", get: (b: BookmarkItem) => [b.notes, b.description].filter(Boolean).join(" ") },
    { key: "createdAt", label: tr("Created date"), type: "date" },
    { key: "favorite", label: tr("My favorites"), type: "preset", test: (b: BookmarkItem) => !!b.is_favorite },
    { key: "shared", label: tr("Shared with people"), type: "preset", test: (b: BookmarkItem) => (b.shared_with || []).length > 0 },
    { key: "no_category", label: tr("No category"), type: "preset", test: (b: BookmarkItem) => !b.category_id },
    { key: "no_tags", label: tr("No tags"), type: "preset", test: (b: BookmarkItem) => !(b.tags || []).length },
  ], [categories, options]);
  const shown = applyRuleFilter(items, ruleFilter, bookmarkFilterFields);

  const sideTabs: { key: Tab; label: string; icon: typeof Star; count?: number }[] = [
    ...VIEW_TABS.map((t) => ({ ...t, label: viewLabel(t.key), count: stats?.[t.key] })),
    { key: "categories", label: viewLabel("categories"), icon: FolderTree, count: categories.length },
    { key: "trash", label: viewLabel("trash"), icon: Trash2, count: stats?.trash },
    ...(admin ? [{ key: "history" as Tab, label: viewLabel("history"), icon: History }] : []),
  ];

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center"><BookmarkIcon className="h-5 w-5" /></div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{tr("Universal Bookmarks")}</h1>
              <p className="text-xs text-slate-500">{tr("Save websites for yourself, your team or the whole company.")}</p>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" className="gap-1.5" onClick={() => setExtOpen(true)}><Chrome className="h-4 w-4" />{tr("Connect extension")}</Button>
            {admin && (stats?.all || 0) > 0 && (
              <Button variant="outline" className="text-red-600" onClick={() => setConfirm({ kind: "all" })}>{tr("Delete all")}</Button>
            )}
            <Button className="gap-1.5" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4" />{tr("Add bookmark")}</Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <button key={c.key} type="button" onClick={() => setTab(c.key)} data-testid={`stat-${c.key}`}
                className={`text-left rounded-xl border bg-white p-3 hover:shadow-sm transition ${tab === c.key ? "border-blue-400 ring-1 ring-blue-200" : "border-slate-200"}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">{c.label}</span>
                  <span className={`h-7 w-7 rounded-lg flex items-center justify-center ${c.cls}`}><Icon className="h-4 w-4" /></span>
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{stats ? stats[c.key as string] ?? 0 : "–"}</div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col lg:flex-row gap-5">
          <nav className="lg:w-56 shrink-0 flex lg:flex-col gap-1 overflow-x-auto" aria-label={tr("Bookmark sections")}>
            {sideTabs.map((t) => {
              const Icon = t.icon;
              const on = tab === t.key;
              return (
                <button key={t.key} type="button" onClick={() => setTab(t.key)} aria-current={on ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm whitespace-nowrap ${on ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                  <Icon className="h-4 w-4" /><span className="flex-1 text-left">{t.label}</span>
                  {t.count !== undefined && <span className={`text-[11px] ${on ? "text-blue-100" : "text-slate-400"}`}>{t.count}</span>}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-w-0 space-y-4">
            {tab === "categories" ? (
              <CategoriesPanel
                categories={categories}
                busy={catCreate.isPending}
                onCreate={(name, color) => catCreate.mutate({ name, color })}
                onRename={(id, name, color) => name && catUpdate.mutate({ id, name, color })}
                onDelete={(cat) => setConfirm({ kind: "category", cat })}
                onPick={(id) => { setFilters((f) => ({ ...f, category_id: id })); setTab("all"); }}
              />
            ) : tab === "history" ? (
              <AuditPanel />
            ) : (
              <>
                <div className="bg-white border rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <Input className="pl-9" placeholder={tr("Search title, website, notes or tags")} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
                    </div>
                    {/* One Filter button: saved rules + date + the old separate dropdowns inside its menu. */}
                    <RuleFilter
                      moduleKey="bookmarks"
                      fields={bookmarkFilterFields}
                      value={ruleFilter}
                      onChange={setRuleFilter}
                      dateFilter={{ value: dateValue, onChange: setDate, field: "Created date" }}
                      extraCount={extraCount}
                      extra={
                        <>
                          <div className="space-y-1">
                            <label htmlFor="bm-f-category" className="text-[10px] font-black uppercase tracking-wider text-slate-400">{tr("Category")}</label>
                            <select id="bm-f-category" aria-label={tr("Category")} className={selectCls} value={filters.category_id} onChange={(e) => setFilter("category_id", e.target.value)}>
                              <option value="">{tr("All categories")}</option>
                              {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label htmlFor="bm-f-owner" className="text-[10px] font-black uppercase tracking-wider text-slate-400">{tr("Saved by")}</label>
                            <select id="bm-f-owner" aria-label={tr("Saved by")} className={selectCls} value={filters.created_by} onChange={(e) => setFilter("created_by", e.target.value)}>
                              <option value="">{tr("Anyone")}</option>
                              {(options?.staff || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label htmlFor="bm-f-dept" className="text-[10px] font-black uppercase tracking-wider text-slate-400">{tr("Department")}</label>
                              <select id="bm-f-dept" aria-label={tr("Department")} className={selectCls} value={filters.department} onChange={(e) => setFilter("department", e.target.value)}>
                                <option value="">{tr("All departments")}</option>
                                {(options?.departments || []).map((d) => <option key={d} value={d}>{d}</option>)}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="bm-f-vis" className="text-[10px] font-black uppercase tracking-wider text-slate-400">{tr("Visibility")}</label>
                              <select id="bm-f-vis" aria-label={tr("Visibility")} className={selectCls} value={filters.visibility} onChange={(e) => setFilter("visibility", e.target.value)}>
                                <option value="">{tr("Any visibility")}</option>
                                <option value="private">{tr("Private")}</option>
                                <option value="team">{tr("Team")}</option>
                                <option value="company">{tr("Company")}</option>
                              </select>
                            </div>
                          </div>
                        </>
                      }
                    />
                    <select aria-label={tr("Sort")} className={selectCls.replace("w-full", "w-auto")} value={filters.sort} onChange={(e) => setFilter("sort", e.target.value)}>
                      <option value="newest">{tr("Newest first")}</option>
                      <option value="oldest">{tr("Oldest first")}</option>
                      <option value="title">{tr("Title A–Z")}</option>
                    </select>
                  </div>
                  {anyFilter && (
                    <button type="button" onClick={clearFilters} className="text-xs text-blue-600 inline-flex items-center gap-1"><X className="h-3 w-3" />{tr("Clear filters")}</button>
                  )}
                </div>

                {tab === "trash" && (
                  <p className="text-xs text-slate-500">{tr("Bookmarks in Trash are deleted for good after")} {options?.trash_days || 30} {tr("days")}.</p>
                )}

                {isLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}
                  </div>
                ) : isError ? (
                  <div className="text-center py-12 border rounded-xl bg-white">
                    <p className="text-sm text-red-600">{tr("Could not load bookmarks.")}</p>
                    <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>{tr("Try again")}</Button>
                  </div>
                ) : shown.length === 0 ? (
                  <div className="text-center py-14 border border-dashed rounded-xl bg-white">
                    <BookmarkIcon className="h-8 w-8 mx-auto text-slate-300" />
                    <p className="mt-2 text-sm text-slate-500">{anyFilter ? tr("No bookmarks match these filters.") : tab === "trash" ? tr("Trash is empty.") : tr("No bookmarks here yet.")}</p>
                    {!anyFilter && tab !== "trash" && (
                      <Button size="sm" className="mt-3 gap-1" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4" />{tr("Add bookmark")}</Button>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {shown.map((b) => (
                      <BookmarkCard key={b._id} b={b} trash={tab === "trash"}
                        onOpen={openUrl} onCopy={copyUrl} onFavorite={(x) => favMut.mutate(x)}
                        onEdit={(x) => { setEditing(x); setFormOpen(true); }} onShare={setSharing}
                        onDelete={(x) => setConfirm({ kind: "delete", item: x })}
                        onRestore={(x) => restoreMut.mutate(x._id)} onPurge={(x) => setConfirm({ kind: "purge", item: x })} />
                    ))}
                  </div>
                )}

                {(list?.pages || 1) > 1 && (
                  <div className="flex items-center justify-center gap-3 text-sm">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{tr("Previous")}</Button>
                    <span>{tr("Page")} {page} / {list.pages} · {list.total} {tr("bookmarks")}</span>
                    <Button size="sm" variant="outline" disabled={page >= list.pages} onClick={() => setPage(page + 1)}>{tr("Next")}</Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <BookmarkFormDialog open={formOpen} onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null); }}
        editing={editing} categories={categories} options={options} saving={saveMut.isPending} onSubmit={(p) => saveMut.mutate(p)} />
      <ExtensionDialog open={extOpen} onOpenChange={setExtOpen} isAdmin={admin} />
      <ShareDialog bookmark={sharing} onClose={() => setSharing(null)} options={options} saving={shareMut.isPending}
        onSubmit={(id, v) => shareMut.mutate({ id, v })} />

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "delete" ? tr("Move to Trash?") : confirm?.kind === "purge" ? tr("Delete forever?") : confirm?.kind === "all" ? tr("Move all bookmarks to Trash?") : tr("Delete category?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "delete" && `"${confirm.item?.title}" ${tr("can be restored from Trash.")}`}
              {confirm?.kind === "purge" && `"${confirm.item?.title}" ${tr("will be removed for good. This cannot be undone.")}`}
              {confirm?.kind === "all" && tr("Every company bookmark goes to Trash. They can be restored from there.")}
              {confirm?.kind === "category" && `"${confirm.cat?.name}": ${tr("bookmarks in it stay, without a category.")}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => {
              if (!confirm) return;
              if (confirm.kind === "delete" && confirm.item) deleteMut.mutate(confirm.item._id);
              if (confirm.kind === "purge" && confirm.item) purgeMut.mutate(confirm.item._id);
              if (confirm.kind === "all") deleteAllMut.mutate();
              if (confirm.kind === "category" && confirm.cat) catDelete.mutate(confirm.cat._id);
              setConfirm(null);
            }}>
              {confirm?.kind === "delete" ? tr("Move to Trash") : tr("Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
