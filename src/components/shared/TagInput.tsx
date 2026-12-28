import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X, Loader2, Tag as TagIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Command as CommandPrimitive } from "cmdk";
import { CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { tagService } from "@/api/services/tag.service";
import { tr } from "@/lib/i18nText";

/**
 * The tag field used everywhere tags are edited (Tasks, Leads, Projects,
 * Tickets, Invoices, Estimates, Proposals, bulk actions): a small "TAGS" label,
 * then a full-width white box with the chips and a blue dashed "+ Add tag".
 * - Chips show the record's tags; × removes one.
 * - "+ Add tag" opens a small input in the box with suggestions under it: pick a
 *   company tag, or type a new name and press Enter — it is saved to the company
 *   tag list straight away. Esc or a click outside closes the input.
 * - Read only (record view): just the chips, no box.
 * - Records still store tag names as text, so nothing else changes.
 */

export const TAG_MAX_LENGTH = 30;
export const TAGS_QUERY_KEY = ["tags"];

type TagRow = { _id?: string; name: string; color?: string };

/** "a, b ,c" → ["a","b","c"] (Leads store tags as one comma separated string). */
export const splitTags = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map((t) => String(t ?? "").trim()).filter(Boolean)
    : String(v ?? "").split(",").map((t) => t.trim()).filter(Boolean);

export const joinTags = (tags: string[]) => tags.join(", ");

/** Trim, single spaces, no commas — the same rule as the server. */
export const cleanTagName = (raw: string) => String(raw ?? "").replace(/,/g, " ").replace(/\s+/g, " ").trim();

export function useCompanyTags(enabled = true) {
  return useQuery<TagRow[]>({
    queryKey: TAGS_QUERY_KEY,
    queryFn: async () => {
      const res: any = await tagService.list();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled,
    staleTime: 60_000,
  });
}

export interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  readOnly?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  /** The label above the box is part of the field, so it looks the same on every page. */
  hideLabel?: boolean;
}

/** Tag chips; with onRemove each chip gets a small ×. */
export function TagChips({ tags, onRemove }: { tags: string[]; onRemove?: (tag: string) => void }) {
  return (
    <>
      {tags.map((t) => (
        <Badge key={t.toLowerCase()} variant="secondary" className="max-w-full gap-1 font-medium rounded-lg px-2.5 py-1 text-xs">
          <span className="truncate">{t}</span>
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove tag ${t}`}
              onClick={() => onRemove(t)}
              className="shrink-0 rounded-sm opacity-60 hover:opacity-100 hover:text-rose-500"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </Badge>
      ))}
    </>
  );
}

export function TagInput({ value, onChange, readOnly, disabled, placeholder = "No tags", className, id, hideLabel }: TagInputProps) {
  const tags = React.useMemo(() => splitTags(value), [value]);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [error, setError] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const addRef = React.useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const { data: companyTags = [], isLoading } = useCompanyTags(!readOnly);

  const has = (name: string) => tags.some((t) => t.toLowerCase() === name.toLowerCase());
  const q = cleanTagName(query);
  const ql = q.toLowerCase();
  const exact = companyTags.find((t) => t.name.toLowerCase() === ql);
  const suggestions = companyTags
    .filter((t) => !has(t.name) && (!ql || t.name.toLowerCase().includes(ql)))
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(ql)) - Number(!b.name.toLowerCase().startsWith(ql)))
    .slice(0, 50);
  const canCreate = !!q && !exact && !has(q);

  const attach = (name: string) => {
    if (!has(name)) onChange([...tags, name]);
    setQuery("");
    setError("");
  };

  const createAndAttach = async () => {
    if (!q) return;
    if (q.length > TAG_MAX_LENGTH) {
      setError(`Tag can be at most ${TAG_MAX_LENGTH} characters`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res: any = await tagService.create(q);
      const saved: TagRow = res?.tag || { name: q };
      queryClient.setQueryData<TagRow[]>(TAGS_QUERY_KEY, (old = []) =>
        old.some((t) => t.name.toLowerCase() === saved.name.toLowerCase())
          ? old
          : [...old, saved].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
      );
      // Setup > Settings > Tags and Theme > Tags list the new tag too.
      queryClient.invalidateQueries({ queryKey: ["settings-tags"] });
      queryClient.invalidateQueries({ queryKey: ["settings-used-tags"] });
      attach(saved.name);
    } catch (e: any) {
      setError(e?.message || "Could not save the tag");
    } finally {
      setSaving(false);
    }
  };

  const remove = (name: string) => onChange(tags.filter((t) => t !== name));
  const locked = readOnly || disabled;
  const close = () => { setOpen(false); setQuery(""); setError(""); };

  const label = !hideLabel && (
    <span className="block text-[11px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-300">{tr("Tags")}</span>
  );

  if (readOnly) {
    return (
      <div id={id} data-testid="tag-input" className={cn("space-y-2", className)}>
        {label}
        <div className="flex flex-wrap items-center gap-1.5">
          <TagChips tags={tags} />
          {tags.length === 0 && <span className="text-xs text-muted-foreground">{tr(placeholder)}</span>}
        </div>
      </div>
    );
  }

  return (
    <div id={id} data-testid="tag-input" className={cn("space-y-2", className)}>
      {label}
      <CommandPrimitive shouldFilter={false} label={tr("Add tag")}>
        <Popover open={open && !disabled} onOpenChange={(o) => { if (!o) close(); }}>
          <div
            ref={boxRef}
            className={cn(
              "flex w-full flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-2.5 py-2.5 min-h-[3.25rem] dark:border-border dark:bg-background",
              disabled && "opacity-60",
            )}
          >
            <TagChips tags={tags} onRemove={locked ? undefined : remove} />
            {disabled && tags.length === 0 && <span className="text-xs text-muted-foreground">{tr(placeholder)}</span>}
            {!disabled && (open ? (
              <PopoverAnchor asChild>
                <CommandPrimitive.Input
                  autoFocus
                  value={query}
                  onValueChange={(v) => { setQuery(v); setError(""); }}
                  placeholder={tr("Search or type a new tag")}
                  maxLength={TAG_MAX_LENGTH + 10}
                  className="h-7 w-52 max-w-full rounded-lg border border-primary/40 bg-transparent px-2 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary/40"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    // Enter with nothing highlighted (e.g. list still loading) still creates.
                    if (!suggestions.length && !exact && canCreate) {
                      e.preventDefault();
                      createAndAttach();
                    }
                  }}
                />
              </PopoverAnchor>
            ) : (
              <button
                ref={addRef}
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-dashed border-primary/40 px-2.5 text-xs font-semibold text-primary hover:bg-primary/5"
              >
                <Plus className="h-3 w-3" /> {tr("Add tag")}
              </button>
            ))}
          </div>
          <PopoverContent
            className="p-0 w-64"
            align="start"
            collisionPadding={8}
            // Typing stays in the input inside the box.
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onEscapeKeyDown={() => setTimeout(() => addRef.current?.focus(), 0)}
            onInteractOutside={(e) => { if (boxRef.current?.contains(e.target as Node)) e.preventDefault(); }}
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
          >
            <CommandList className="max-h-60 overscroll-contain">
              {canCreate && (
                <CommandGroup>
                  <CommandItem value={`__create__${q}`} onSelect={createAndAttach} disabled={saving}>
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    <span className="truncate">{tr("Create \"")}{q}"</span>
                  </CommandItem>
                </CommandGroup>
              )}
              {exact && !has(exact.name) && (
                <CommandGroup>
                  <CommandItem value={`__exact__${exact.name}`} onSelect={() => attach(exact.name)}>
                    <TagIcon className="mr-2 h-4 w-4 shrink-0 opacity-60" />
                    <span className="truncate">{exact.name}</span>
                  </CommandItem>
                </CommandGroup>
              )}
              {suggestions.filter((t) => t !== exact).length > 0 && (
                <CommandGroup heading={q ? "Existing tags" : "Company tags"}>
                  {suggestions.filter((t) => t !== exact).map((t) => (
                    <CommandItem key={t._id || t.name} value={t.name} onSelect={() => attach(t.name)}>
                      <TagIcon className="mr-2 h-4 w-4 shrink-0 opacity-60" />
                      <span className="truncate">{t.name}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {!canCreate && !suggestions.length && !(exact && !has(exact.name)) && (
                <p className="py-5 text-center text-xs text-muted-foreground">
                  {isLoading
                    ? "Loading tags…"
                    : q
                      ? "Already added"
                      : companyTags.length
                        ? "All tags are added. Type a name to create a new one."
                        : "No tags yet. Type a name to create one."}
                </p>
              )}
            </CommandList>
            <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground flex justify-between">
              <span className={cn(error && "text-rose-500 font-semibold")}>{error || "Enter = add, Esc = close"}</span>
              <span className={cn(q.length > TAG_MAX_LENGTH && "text-rose-500 font-semibold")}>{q.length}/{TAG_MAX_LENGTH}</span>
            </div>
          </PopoverContent>
        </Popover>
      </CommandPrimitive>
    </div>
  );
}

/** Setup > Settings > Tags: add a tag to the company list without opening a record. */
export function AddCompanyTag({ onAdded }: { onAdded?: (name: string) => void }) {
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const queryClient = useQueryClient();

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = cleanTagName(name);
    if (!q) return setError("Type a tag name");
    if (q.length > TAG_MAX_LENGTH) return setError(`Tag can be at most ${TAG_MAX_LENGTH} characters`);
    setSaving(true);
    setError("");
    try {
      const res: any = await tagService.create(q);
      if (res?.existing) setError(`"${res.tag?.name || q}" already exists`);
      else setName("");
      queryClient.invalidateQueries({ queryKey: TAGS_QUERY_KEY });
      onAdded?.(res?.tag?.name || q);
    } catch (err: any) {
      setError(err?.message || "Could not save the tag");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-1">
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => { setName(e.target.value); setError(""); }}
          placeholder={tr("New tag name")}
          aria-label={tr("New tag name")}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {tr("Add tag")}
        </button>
      </div>
      <p className={cn("text-xs", error ? "text-rose-500 font-semibold" : "text-muted-foreground")}>
        {error || `Up to ${TAG_MAX_LENGTH} characters. Same name in another case counts as the same tag.`}
      </p>
    </form>
  );
}

export default TagInput;
