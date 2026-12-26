import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Lock, Users, Building2 } from "lucide-react";
import { tr } from "@/lib/i18nText";
import { BookmarkCategory, BookmarkItem, BookmarkOptions, Visibility, checkUrl } from "./types";

export const selectCls =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

export interface SharingValue {
  visibility: Visibility;
  department_ids: string[];
  shared_with: string[];
}

/** Visibility radio + department checkboxes (+ people when withPeople). */
export function SharingFields({
  value, onChange, options, withPeople,
}: { value: SharingValue; onChange: (v: SharingValue) => void; options?: BookmarkOptions; withPeople?: boolean }) {
  const [find, setFind] = useState("");
  const depts = options?.departments || [];
  const people = useMemo(
    () => (options?.staff || []).filter((s) => s.name.toLowerCase().includes(find.toLowerCase())).slice(0, 100),
    [options, find],
  );
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const choices: { v: Visibility; label: string; hint: string; icon: typeof Lock }[] = [
    { v: "private", label: tr("Private"), hint: tr("Only you"), icon: Lock },
    { v: "team", label: tr("Team"), hint: tr("Your department"), icon: Users },
    { v: "company", label: tr("Company"), hint: tr("Everyone in the company"), icon: Building2 },
  ];

  return (
    <div className="space-y-3">
      <div>
        <Label className="text-xs font-semibold">{tr("Who can see it")}</Label>
        <div role="radiogroup" className="mt-1 grid grid-cols-3 gap-2">
          {choices.map((c) => {
            const Icon = c.icon;
            const on = value.visibility === c.v;
            return (
              <button key={c.v} type="button" role="radio" aria-checked={on} data-testid={`vis-${c.v}`}
                onClick={() => onChange({ ...value, visibility: c.v, department_ids: c.v === "team" && !value.department_ids.length ? (options?.my_departments || []).slice(0, 1) : value.department_ids })}
                className={`rounded-lg border p-2 text-left transition ${on ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}>
                <div className="flex items-center gap-1.5 text-sm font-medium"><Icon className="h-3.5 w-3.5" />{c.label}</div>
                <div className="text-[11px] text-slate-500">{c.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {value.visibility === "team" && (
        <div>
          <Label className="text-xs font-semibold">{tr("Departments")}</Label>
          {depts.length === 0 ? (
            <p className="text-xs text-red-600 mt-1">{tr("You are not in any department. Ask your admin to add you to one.")}</p>
          ) : (
            <div className="mt-1 flex flex-wrap gap-2 max-h-32 overflow-y-auto">
              {depts.map((d) => (
                <label key={d} className="flex items-center gap-1.5 text-sm border rounded-md px-2 py-1 cursor-pointer">
                  <Checkbox checked={value.department_ids.includes(d)} onCheckedChange={() => onChange({ ...value, department_ids: toggle(value.department_ids, d) })} />
                  {d}
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {withPeople && (
        <div>
          <Label className="text-xs font-semibold">{tr("Also share with these people")}</Label>
          <Input className="mt-1 h-8" placeholder={tr("Search staff")} value={find} onChange={(e) => setFind(e.target.value)} />
          <div className="mt-1 max-h-40 overflow-y-auto border rounded-md divide-y">
            {people.map((p) => (
              <label key={p._id} className="flex items-center gap-2 px-2 py-1.5 text-sm cursor-pointer hover:bg-slate-50">
                <Checkbox checked={value.shared_with.includes(p._id)} onCheckedChange={() => onChange({ ...value, shared_with: toggle(value.shared_with, p._id) })} />
                {p.name}
              </label>
            ))}
            {!people.length && <div className="px-2 py-2 text-xs text-slate-400">{tr("No staff found")}</div>}
          </div>
          {value.shared_with.length > 0 && <p className="text-[11px] text-slate-500 mt-1">{value.shared_with.length} {tr("selected")}</p>}
        </div>
      )}
    </div>
  );
}

export interface BookmarkFormValue {
  title: string;
  url: string;
  description: string;
  notes: string;
  tags: string;
  category_id: string;
  sharing: SharingValue;
}

const emptyForm = (): BookmarkFormValue => ({
  title: "", url: "", description: "", notes: "", tags: "", category_id: "",
  sharing: { visibility: "private", department_ids: [], shared_with: [] },
});

export function BookmarkFormDialog({
  open, onOpenChange, editing, categories, options, saving, onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing: BookmarkItem | null;
  categories: BookmarkCategory[];
  options?: BookmarkOptions;
  saving: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [f, setF] = useState<BookmarkFormValue>(emptyForm);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (editing) {
      setF({
        title: editing.title || "",
        url: editing.url || "",
        description: editing.description || "",
        notes: editing.notes || "",
        tags: (editing.tags || []).join(", "),
        category_id: editing.category_id?._id || "",
        sharing: {
          visibility: editing.visibility || (editing.is_private ? "private" : "company"),
          department_ids: editing.department_ids || [],
          shared_with: (editing.shared_with || []).map((p) => p._id),
        },
      });
    } else setF(emptyForm());
  }, [open, editing]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return setError(tr("Bookmark title is required."));
    const urlErr = checkUrl(f.url);
    if (urlErr) return setError(urlErr === "Bookmark URL is required." ? tr("Bookmark URL is required.") : urlErr === "This kind of link is blocked for safety." ? tr("This kind of link is blocked for safety.") : tr("URL must start with http://, https:// or /"));
    if (f.sharing.visibility === "team" && !f.sharing.department_ids.length) return setError(tr("Choose at least one department for a team bookmark."));
    onSubmit({
      title: f.title.trim(),
      url: f.url.trim(),
      description: f.description,
      notes: f.notes,
      tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
      category_id: f.category_id || null,
      visibility: f.sharing.visibility,
      department_ids: f.sharing.visibility === "team" ? f.sharing.department_ids : [],
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? tr("Edit bookmark") : tr("Add bookmark")}</DialogTitle>
          <DialogDescription>{tr("Save a website or a CRM page so you and your team can find it again.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div>
            <Label htmlFor="bm-title" className="text-xs font-semibold">{tr("Title")} *</Label>
            <Input id="bm-title" value={f.title} maxLength={300} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="bm-url" className="text-xs font-semibold">{tr("URL")} *</Label>
            <Input id="bm-url" value={f.url} maxLength={2048} placeholder="https://… or /admin/customers" onChange={(e) => setF({ ...f, url: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="bm-cat" className="text-xs font-semibold">{tr("Category")}</Label>
              <select id="bm-cat" className={selectCls} value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
                <option value="">{tr("No category")}</option>
                {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="bm-tags" className="text-xs font-semibold">{tr("Tags")}</Label>
              <Input id="bm-tags" value={f.tags} placeholder={tr("comma, separated")} onChange={(e) => setF({ ...f, tags: e.target.value })} />
            </div>
          </div>
          <div>
            <Label htmlFor="bm-desc" className="text-xs font-semibold">{tr("Description")}</Label>
            <Textarea id="bm-desc" rows={2} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="bm-notes" className="text-xs font-semibold">{tr("Notes")}</Label>
            <Textarea id="bm-notes" rows={2} maxLength={5000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </div>
          <SharingFields value={f.sharing} onChange={(sharing) => setF({ ...f, sharing })} options={options} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{tr("Cancel")}</Button>
            <Button type="submit" disabled={saving}>{saving ? tr("Saving...") : editing ? tr("Save changes") : tr("Save bookmark")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ShareDialog({
  bookmark, onClose, options, saving, onSubmit,
}: {
  bookmark: BookmarkItem | null;
  onClose: () => void;
  options?: BookmarkOptions;
  saving: boolean;
  onSubmit: (id: string, sharing: SharingValue) => void;
}) {
  const [v, setV] = useState<SharingValue>({ visibility: "private", department_ids: [], shared_with: [] });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!bookmark) return;
    setError("");
    setV({
      visibility: bookmark.visibility || (bookmark.is_private ? "private" : "company"),
      department_ids: bookmark.department_ids || [],
      shared_with: (bookmark.shared_with || []).map((p) => p._id),
    });
  }, [bookmark]);

  return (
    <Dialog open={!!bookmark} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("Share bookmark")}</DialogTitle>
          <DialogDescription className="truncate">{bookmark?.title}</DialogDescription>
        </DialogHeader>
        <SharingFields value={v} onChange={setV} options={options} withPeople />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tr("Cancel")}</Button>
          <Button disabled={saving} onClick={() => {
            if (v.visibility === "team" && !v.department_ids.length) return setError(tr("Choose at least one department for a team bookmark."));
            if (bookmark) onSubmit(bookmark._id, { ...v, department_ids: v.visibility === "team" ? v.department_ids : [] });
          }}>
            {saving ? tr("Saving...") : tr("Share")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
