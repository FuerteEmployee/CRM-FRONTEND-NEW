import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Pencil, Trash2, Check, X, Plus } from "lucide-react";
import { tr } from "@/lib/i18nText";
import { bookmarkService } from "@/api/services/bookmark.service";
import { BookmarkCategory } from "./types";

/** Categories tab: list with counts; add; rename / delete (admin or the maker). */
export function CategoriesPanel({
  categories, onCreate, onRename, onDelete, onPick, busy,
}: {
  categories: BookmarkCategory[];
  onCreate: (name: string, color: string) => void;
  onRename: (id: string, name: string, color: string) => void;
  onDelete: (c: BookmarkCategory) => void;
  onPick: (id: string) => void;
  busy: boolean;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#2563eb");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");

  return (
    <div className="space-y-4">
      <form className="flex gap-2 max-w-md" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onCreate(name.trim(), color); setName(""); } }}>
        <Input placeholder={tr("New category name")} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <input type="color" aria-label={tr("Colour")} value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-10 rounded border" />
        <Button type="submit" disabled={busy || !name.trim()} className="gap-1"><Plus className="h-4 w-4" />{tr("Add")}</Button>
      </form>
      {categories.length === 0 ? (
        <p className="text-sm text-slate-500">{tr("No categories yet.")}</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <div key={c._id} className="flex items-center gap-2 border rounded-lg px-3 py-2 bg-white">
              {editId === c._id ? (
                <>
                  <input type="color" aria-label={tr("Colour")} value={editColor || "#2563eb"} onChange={(e) => setEditColor(e.target.value)} className="h-7 w-8 rounded border" />
                  <Input className="h-8" value={editName} maxLength={60} onChange={(e) => setEditName(e.target.value)} />
                  <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={tr("Save")} onClick={() => { onRename(c._id, editName.trim(), editColor); setEditId(null); }}><Check className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={tr("Cancel")} onClick={() => setEditId(null)}><X className="h-4 w-4" /></Button>
                </>
              ) : (
                <>
                  <span className="h-3 w-3 rounded-full shrink-0" style={{ background: c.color || "#94a3b8" }} />
                  <button type="button" className="text-sm font-medium flex-1 text-left truncate hover:text-blue-600" onClick={() => onPick(c._id)}>{c.name}</button>
                  <Badge variant="secondary" className="text-[10px]">{c.count || 0}</Badge>
                  {c.can_edit && (
                    <>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400" aria-label={tr("Edit")} onClick={() => { setEditId(c._id); setEditName(c.name); setEditColor(c.color || ""); }}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-slate-400 hover:text-red-600" aria-label={tr("Delete")} onClick={() => onDelete(c)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const ACTION_KEYS = ["created", "updated", "deleted", "restored", "purged", "shared", "visibility_changed", "favorited", "unfavorited"];
const actionLabel = (k: string) => ({
  created: tr("Saved"), updated: tr("Edited"), deleted: tr("Moved to Trash"), restored: tr("Restored"), purged: tr("Deleted forever"),
  shared: tr("Shared"), visibility_changed: tr("Changed who can see it"), favorited: tr("Added to favorites"), unfavorited: tr("Removed from favorites"),
} as Record<string, string>)[k] || k;
const visLabel = (v: string) => ({ private: tr("Private"), team: tr("Team"), company: tr("Company") } as Record<string, string>)[v] || v;

interface AuditItem {
  _id: string;
  action: string;
  title?: string;
  createdAt: string;
  staff_id?: { firstname?: string; lastname?: string } | null;
  details?: Record<string, unknown>;
}

/** History tab (admin): who did what, newest first. */
export function AuditPanel() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["bookmark-audit", page, action],
    queryFn: () => bookmarkService.audit({ page, limit: 50, action }),
  });
  const items: AuditItem[] = data?.items || [];

  const detail = (a: AuditItem) => {
    const d = a.details || {};
    if (a.action === "visibility_changed") return `${visLabel(String(d.from || ""))} → ${visLabel(String(d.to || ""))}`;
    if (a.action === "updated" && Array.isArray(d.fields)) return (d.fields as string[]).join(", ");
    if (a.action === "deleted" && d.all) return `${tr("All bookmarks")} (${d.count})`;
    return "";
  };

  return (
    <div className="space-y-3">
      <select aria-label={tr("Action")} className="h-9 rounded-md border px-2 text-sm" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
        <option value="">{tr("All actions")}</option>
        {ACTION_KEYS.map((k) => <option key={k} value={k}>{actionLabel(k)}</option>)}
      </select>
      {isLoading ? (
        <p className="text-sm text-slate-500">{tr("Loading...")}</p>
      ) : isError ? (
        <p className="text-sm text-red-600">{tr("Could not load the history.")}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-500">{tr("No history yet.")}</p>
      ) : (
        <div className="overflow-x-auto border rounded-lg bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr><th className="text-left p-2">{tr("When")}</th><th className="text-left p-2">{tr("Who")}</th><th className="text-left p-2">{tr("What")}</th><th className="text-left p-2">{tr("Bookmark")}</th><th className="text-left p-2">{tr("Details")}</th></tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a._id} className="border-t">
                  <td className="p-2 whitespace-nowrap text-xs text-slate-500">{new Date(a.createdAt).toLocaleString()}</td>
                  <td className="p-2">{`${a.staff_id?.firstname || ""} ${a.staff_id?.lastname || ""}`.trim() || "—"}</td>
                  <td className="p-2">{actionLabel(a.action)}</td>
                  <td className="p-2 max-w-[260px] truncate">{a.title || "—"}</td>
                  <td className="p-2 text-xs text-slate-500">{detail(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(data?.pages || 1) > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{tr("Previous")}</Button>
          <span>{page} / {data.pages}</span>
          <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{tr("Next")}</Button>
        </div>
      )}
    </div>
  );
}
