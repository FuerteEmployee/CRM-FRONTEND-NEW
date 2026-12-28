import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getFileUrl } from "@/hrms/utils/fileUrl";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

/** A project team member as the projects API sends it:
 *  { _id, firstname, lastname, avatar } or { _id, unknown: true } for a
 *  deleted staff. A plain id string (older responses) is treated as unknown. */
export type TeamMember = { _id?: string; firstname?: string; lastname?: string; avatar?: string; unknown?: boolean } | string;

export const memberName = (m: TeamMember) => {
  if (!m || typeof m === "string" || m.unknown) return tr("Unknown member");
  return `${m.firstname || ""} ${m.lastname || ""}`.trim() || tr("Unknown member");
};

export const memberInitials = (m: TeamMember) => {
  if (!m || typeof m === "string" || m.unknown) return "?";
  const parts = `${m.firstname || ""} ${m.lastname || ""}`.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] || "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
};

const avatarOf = (m: TeamMember) => (m && typeof m !== "string" && !m.unknown && m.avatar ? getFileUrl(m.avatar) : "");

/** Overlapping avatar stack with "+N" for the rest. Hover shows the full name. */
export function MemberAvatars({ members, max = 3, className }: { members?: TeamMember[]; max?: number; className?: string }) {
  const list = Array.isArray(members) ? members : [];
  if (!list.length) return <span className="text-[10px] text-muted-foreground">-</span>;
  const shown = list.slice(0, max);
  const rest = list.length - shown.length;
  return (
    <div className={cn("flex -space-x-2 justify-center", className)} data-testid="member-avatars">
      {shown.map((m, i) => (
        <Avatar key={(typeof m === "string" ? m : m?._id) || i} className="h-6 w-6 border border-white shadow-sm" title={memberName(m)}>
          {avatarOf(m) && <AvatarImage src={avatarOf(m)} alt={memberName(m)} className="object-cover" />}
          <AvatarFallback className="bg-primary/5 text-primary text-[8px] font-bold">{memberInitials(m)}</AvatarFallback>
        </Avatar>
      ))}
      {rest > 0 && (
        <div
          className="h-6 w-6 border border-white shadow-sm bg-zinc-50 flex items-center justify-center rounded-full text-[8px] font-bold text-zinc-400"
          title={list.slice(max).map(memberName).join(", ")}
        >
          +{rest}
        </div>
      )}
    </div>
  );
}

/** Full list with photo/initials and the whole name, for pages with room. */
export function MemberList({ members }: { members?: TeamMember[] }) {
  const list = Array.isArray(members) ? members : [];
  if (!list.length) return <p className="text-sm text-muted-foreground">{tr("No members")}</p>;
  return (
    <div className="flex flex-wrap gap-2" data-testid="member-list">
      {list.map((m, i) => (
        <div key={(typeof m === "string" ? m : m?._id) || i} className="flex items-center gap-2 rounded-full bg-muted/50 pl-1 pr-3 py-1">
          <Avatar className="h-6 w-6">
            {avatarOf(m) && <AvatarImage src={avatarOf(m)} alt={memberName(m)} className="object-cover" />}
            <AvatarFallback className="bg-primary/10 text-primary text-[9px] font-bold">{memberInitials(m)}</AvatarFallback>
          </Avatar>
          <span className={cn("text-xs font-semibold", (typeof m === "string" || m?.unknown) && "text-muted-foreground italic")}>{memberName(m)}</span>
        </div>
      ))}
    </div>
  );
}
