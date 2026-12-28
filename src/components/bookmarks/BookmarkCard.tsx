import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Star, ExternalLink, ArrowRight, Pencil, Share2, Trash2, Copy, RotateCcw, Lock, Users, Building2,
  Compass, Globe, UserCheck, Chrome,
} from "lucide-react";
import { tr } from "@/lib/i18nText";
import { BookmarkItem, personName } from "./types";

const VIS = {
  private: { label: () => tr("Private"), icon: Lock, cls: "bg-amber-50 text-amber-700 border-amber-200" },
  team: { label: () => tr("Team"), icon: Users, cls: "bg-violet-50 text-violet-700 border-violet-200" },
  company: { label: () => tr("Company"), icon: Building2, cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
} as const;

function Favicon({ b }: { b: BookmarkItem }) {
  const [broken, setBroken] = useState(false);
  if (b.url.startsWith("/")) return <Compass className="h-5 w-5 text-blue-600" />;
  const host = b.domain || (() => { try { return new URL(b.url).hostname; } catch { return ""; } })();
  const src = b.favicon || (host && host.includes(".") ? `https://icons.duckduckgo.com/ip3/${host}.ico` : "");
  if (!src || broken) return <Globe className="h-5 w-5 text-slate-400" />;
  return <img src={src} alt="" className="h-5 w-5 rounded object-contain" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
}

interface Props {
  b: BookmarkItem;
  trash?: boolean;
  onOpen: (b: BookmarkItem) => void;
  onCopy: (b: BookmarkItem) => void;
  onFavorite: (b: BookmarkItem) => void;
  onEdit: (b: BookmarkItem) => void;
  onShare: (b: BookmarkItem) => void;
  onDelete: (b: BookmarkItem) => void;
  onRestore: (b: BookmarkItem) => void;
  onPurge: (b: BookmarkItem) => void;
}

export function BookmarkCard({ b, trash, onOpen, onCopy, onFavorite, onEdit, onShare, onDelete, onRestore, onPurge }: Props) {
  const vis = VIS[b.visibility || (b.is_private ? "private" : "company")];
  const VisIcon = vis.icon;
  const internal = b.url.startsWith("/");
  const owner = personName(b.created_by);
  const date = b.createdAt ? new Date(b.createdAt).toLocaleDateString() : "";

  return (
    <div data-testid={`bookmark-card-${b._id}`} className="group flex flex-col bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs hover:shadow-md hover:border-blue-300/60 transition-all min-w-0">
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => onOpen(b)} title={tr("Open")}
          className="h-10 w-10 shrink-0 rounded-lg bg-slate-50 border border-slate-200/70 flex items-center justify-center group-hover:bg-blue-50">
          <Favicon b={b} />
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpen(b)} className="font-semibold text-sm text-slate-800 hover:text-blue-600 text-left line-clamp-2 break-words">
            {b.title}
          </button>
          <div className="text-[11px] text-slate-500 font-mono truncate" title={b.url}>{internal ? b.url : b.domain || b.url}</div>
        </div>
        {!trash && (
          <button type="button" onClick={() => onFavorite(b)} aria-label={b.is_favorite ? tr("Remove from favorites") : tr("Add to favorites")}
            className="p-1 rounded hover:bg-amber-50">
            <Star className={`h-4 w-4 ${b.is_favorite ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
          </button>
        )}
      </div>

      {b.description && <p className="mt-2 text-xs text-slate-600 line-clamp-2">{b.description}</p>}
      {b.notes && <p className="mt-1.5 text-xs text-slate-500 italic line-clamp-2 bg-slate-50 rounded px-2 py-1">{b.notes}</p>}

      <div className="mt-2 flex flex-wrap gap-1">
        <Badge variant="outline" className={`text-[10px] h-5 gap-1 ${vis.cls}`}>
          <VisIcon className="h-3 w-3" />{vis.label()}
          {b.visibility === "team" && b.department_ids?.length ? `: ${b.department_ids.join(", ")}` : ""}
        </Badge>
        {b.category_id && (
          <Badge variant="outline" className="text-[10px] h-5" style={b.category_id.color ? { borderColor: b.category_id.color, color: b.category_id.color } : undefined}>
            {b.category_id.name}
          </Badge>
        )}
        {(b.shared_with?.length || 0) > 0 && (
          <Badge variant="outline" className="text-[10px] h-5 gap-1 bg-sky-50 text-sky-700 border-sky-200">
            <UserCheck className="h-3 w-3" />{b.shared_with!.length}
          </Badge>
        )}
        {b.source === "chrome_extension" && (
          <Badge variant="outline" className="text-[10px] h-5 gap-1"><Chrome className="h-3 w-3" />{tr("Extension")}</Badge>
        )}
        {(b.tags || []).map((t) => (
          <Badge key={t} variant="secondary" className="text-[10px] h-5 font-normal">#{t}</Badge>
        ))}
      </div>

      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400 truncate">
          {owner && <>{owner} · </>}{date}
        </span>
        <div className="flex items-center shrink-0">
          {trash ? (
            b.can_edit && (
              <>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1" onClick={() => onRestore(b)}>
                  <RotateCcw className="h-3.5 w-3.5" />{tr("Restore")}
                </Button>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-red-600 hover:bg-red-50" onClick={() => onPurge(b)}>
                  {tr("Delete forever")}
                </Button>
              </>
            )
          ) : (
            <>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-blue-600" title={tr("Open")} onClick={() => onOpen(b)}>
                {internal ? <ArrowRight className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400" title={tr("Copy URL")} onClick={() => onCopy(b)}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
              {b.can_edit && (
                <>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400" title={tr("Share")} onClick={() => onShare(b)}>
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400" title={tr("Edit")} onClick={() => onEdit(b)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-red-600" title={tr("Delete")} onClick={() => onDelete(b)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
