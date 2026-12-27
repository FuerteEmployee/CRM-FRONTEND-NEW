import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCheck, CornerDownRight, EyeOff, Eye, ExternalLink, MessageSquare, Reply, Trash2, UserPlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { staffService } from "@/api/services/staff.service";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { socialService } from "@/api/services/social.service";
import {
  PlatformBadge,
  PlatformLogo,
  SocialEmptyActions,
  SocialEmptyState,
  SocialErrorState,
  SocialFiltersBar,
  SocialLastSync,
  SocialPageHeader,
  SocialPagination,
  formatDateTime,
} from "@/components/social/SocialShared";
import { tr } from "@/lib/i18nText";

const staffName = (s: any) => [s?.firstname, s?.lastname].filter(Boolean).join(" ") || s?.email || "";
const INBOX = [
  { key: "all", label: "All comments" },
  { key: "unanswered", label: "Unanswered" },
  { key: "mine", label: "Assigned to me" },
];

/** Reply / assign / status / hide / delete for one comment (needs the Reply switch). */
function CommentActions({ c, staff, canHide }: { c: any; staff: any[]; canHide: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState("");
  const run = useMutation({
    mutationFn: async ({ action, value }: { action: string; value?: any }) => {
      if (action === "reply") return socialService.replyToComment(c._id, value);
      if (action === "assign") return socialService.assignComment(c._id, value);
      if (action === "status") return socialService.setCommentStatus(c._id, value);
      if (action === "hide") return socialService.hideComment(c._id, value);
      return socialService.deleteComment(c._id);
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["social-comments"] });
      if (v.action === "reply") { setReplying(false); setText(""); }
      toast({ title: tr(v.action === "reply" ? "Reply sent" : "Saved") });
    },
    onError: (err: any) => toast({ title: err?.message || tr("Action failed"), variant: "destructive" }),
  });
  if (c.deletedOnPlatformAt) return <p className="text-xs text-destructive">{tr("Deleted from the platform")}</p>;
  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setReplying((r) => !r)}><Reply className="h-3.5 w-3.5" /> {tr("Reply")}</Button>
        <Select value={c.assignedTo?._id || "none"} onValueChange={(v) => run.mutate({ action: "assign", value: v === "none" ? null : v })}>
          <SelectTrigger className="h-7 w-40 text-xs" aria-label={tr("Assign")}>
            <UserPlus className="mr-1 h-3.5 w-3.5" /><SelectValue placeholder={tr("Assign")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{tr("Not assigned")}</SelectItem>
            {staff.map((s: any) => <SelectItem key={s._id} value={s._id}>{staffName(s)}</SelectItem>)}
          </SelectContent>
        </Select>
        {c.replyStatus !== "answered" ? (
          <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => run.mutate({ action: "status", value: "answered" })}><CheckCheck className="h-3.5 w-3.5" /> {tr("Mark answered")}</Button>
        ) : (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => run.mutate({ action: "status", value: "unanswered" })}>{tr("Mark unanswered")}</Button>
        )}
        {c.replyStatus !== "ignored" && (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => run.mutate({ action: "status", value: "ignored" })}>{tr("Ignore")}</Button>
        )}
        {canHide && (
          <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => run.mutate({ action: "hide", value: !c.isHidden })}>
            {c.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} {c.isHidden ? tr("Unhide") : tr("Hide")}
          </Button>
        )}
        <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive" aria-label={tr("Delete")}
          onClick={() => window.confirm(tr("Delete this comment on the platform?")) && run.mutate({ action: "delete" })}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
        {run.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      </div>
      {replying && (
        <div className="flex gap-2">
          <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Write a reply as the page...")} className="text-sm" />
          <Button size="sm" disabled={!text.trim() || run.isPending} onClick={() => run.mutate({ action: "reply", value: text.trim() })}>{tr("Send")}</Button>
        </div>
      )}
    </div>
  );
}

const initialsOf = (name?: string) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

export default function SocialComments() {
  // Analytics drill-down links pass ?platform= as the starting filter.
  const [params] = useSearchParams();
  const [platform, setPlatform] = useState(params.get("platform") || "all");
  const [postId, setPostId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [inbox, setInbox] = useState(params.get("inbox") || "all");

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["social-comments", platform, postId, search, page, inbox],
    queryFn: () =>
      socialService.getComments({
        platform, postId, search, page, limit: 20,
        ...(inbox === "unanswered" ? { replyStatus: "unanswered", topLevel: 1 } : {}),
        ...(inbox === "mine" ? { assigned: "me" } : {}),
      }),
  });
  const meta: any = useQuery({ queryKey: ["social-publish", "meta"], queryFn: () => socialService.getPublishMeta() }).data;
  const canReply = !!meta?.can?.reply;
  const caps = meta?.capabilities || {};
  const { data: staffList = [] } = useQuery<any[]>({
    queryKey: ["staff"],
    queryFn: async () => { const r: any = await staffService.getAll(); return Array.isArray(r) ? r : r?.data || []; },
    enabled: canReply,
    staleTime: 5 * 60 * 1000,
  });

  const comments = data?.comments || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };
  const hasFilters = platform !== "all" || !!postId || !!search;

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <SocialPageHeader
          icon={MessageSquare}
          title="Comments"
          description="Every comment from your connected accounts in one place: reply, assign, hide or delete without leaving the CRM."
          actions={<SocialLastSync value={data?.lastSyncedAt} />}
        />

        <div className="flex flex-wrap gap-2">
          {INBOX.map((t) => (
            <button key={t.key} type="button" onClick={() => { setInbox(t.key); setPage(1); }}
              className={cn("rounded-full border px-3 py-1 text-xs", inbox === t.key ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted")}>
              {tr(t.label)}{t.key === "unanswered" && typeof data?.unansweredCount === "number" ? ` (${data.unansweredCount})` : ""}
            </button>
          ))}
        </div>

        <SocialFiltersBar
          platform={platform}
          onPlatformChange={(v) => {
            setPlatform(v);
            setPage(1);
          }}
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          searchPlaceholder="Search comment text or author..."
          extra={
            <div className="w-full sm:w-[230px]">
              <Input
                placeholder={tr("Filter by external Post ID...")}
                value={postId}
                onChange={(e) => {
                  setPostId(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          }
        />

        {isError ? (
          <SocialErrorState
            message={(error as any)?.message || "Failed to load comments."}
            onRetry={() => refetch()}
            retrying={isFetching}
          />
        ) : isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="flex gap-3 p-4">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : comments.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="p-0">
              {hasFilters ? (
                <SocialEmptyState
                  icon={MessageSquare}
                  title="No comments collected for the selected filters."
                  description="Try a different platform, post ID or search term."
                />
              ) : (
                <SocialEmptyState
                  showLogos
                  title="No comments synced yet — connect an account or run a sync"
                  description="Comments on your connected accounts' posts and videos appear here, read-only."
                  action={<SocialEmptyActions />}
                />
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {comments.map((c: any) => (
              <Card key={c._id} className="shadow-sm">
                <CardContent className="p-4">
                  <div className="flex gap-3">
                    <div className="relative h-9 w-9 shrink-0">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                        {initialsOf(c.commenter?.name)}
                      </div>
                      <span className="absolute -bottom-1 -right-1 rounded-full bg-background p-[1.5px]" style={{ lineHeight: 0 }}>
                        <PlatformLogo platform={c.platform} size={15} decorative />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="font-semibold text-sm">{c.commenter?.name || "Unknown / External"}</span>
                          <PlatformBadge platform={c.platform} />
                          {!c.isFromOwnAccount && (
                            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              c.replyStatus === "answered" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : c.replyStatus === "ignored" ? "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300")}>
                              {tr(c.replyStatus === "answered" ? "Answered" : c.replyStatus === "ignored" ? "Ignored" : "Unanswered")}
                            </span>
                          )}
                          {c.isHidden && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] dark:bg-slate-700">{tr("Hidden")}</span>}
                          {c.assignedTo && <span className="text-[11px] text-muted-foreground">→ {staffName(c.assignedTo)}</span>}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="whitespace-nowrap">{formatDateTime(c.commentCreatedAt)}</span>
                          {c.permalink && (
                            <a href={c.permalink} target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                              {tr("Open")} <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                      <p className="text-sm break-words">{c.text}</p>
                      <div className="text-xs text-muted-foreground truncate">
                        {tr("Post:")} {c.postId?.accountName || "Account"} · {c.postId?.caption ? c.postId.caption.slice(0, 90) : c.externalPostId}
                      </div>
                      {c.answeredByName && <div className="text-[11px] text-emerald-600">{tr("Answered by")} {c.answeredByName}</div>}
                      {canReply && !c.isFromOwnAccount && <CommentActions c={c} staff={staffList} canHide={caps[c.platform]?.hide !== false} />}
                      {(c.replies || []).length > 0 && (
                        <div className="mt-2 pl-3 border-l-2 space-y-2">
                          {c.replies.map((r: any) => (
                            <div key={r._id} className="text-xs bg-muted/40 rounded-md p-2">
                              <div className="flex justify-between gap-2 font-medium">
                                <span className="inline-flex items-center gap-1 min-w-0">
                                  <CornerDownRight className="h-3 w-3 text-muted-foreground shrink-0" />
                                  <span className="truncate">{r.commenter?.name || "Unknown / External"}</span>
                                </span>
                                <span className="text-muted-foreground whitespace-nowrap">{formatDateTime(r.commentCreatedAt)}</span>
                              </div>
                              <p className="mt-0.5 break-words">{r.text}</p>
                              {r.repliedFromCrmByName && <p className="mt-0.5 text-[10px] text-muted-foreground">{tr("Sent from CRM by")} {r.repliedFromCrmByName}</p>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {!isError && (comments.length > 0 || page > 1) && (
          <SocialPagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            noun="comments"
            canPrev={page > 1}
            canNext={page < pagination.totalPages}
            onPrev={() => setPage((p) => p - 1)}
            onNext={() => setPage((p) => p + 1)}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
