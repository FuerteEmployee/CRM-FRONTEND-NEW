// Social Media > Publishing: posts written in the CRM — drafts, waiting for
// approval, scheduled, published, failed. New post / edit opens SocialComposer.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock, CheckCircle2, ExternalLink, Loader2, Pencil, Plus, RotateCw, Send, ShieldCheck, Trash2, XCircle, Clock3,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { socialService } from "@/api/services/social.service";
import { useToast } from "@/hooks/use-toast";
import { usePermissionContext } from "@/context/PermissionContext";
import { PlatformLogo, SocialPageHeader, SocialPagination, formatDateTime } from "@/components/social/SocialShared";
import { SocialComposer, composeText, type PublishMeta, type PublishPost } from "@/components/social/SocialComposer";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

const TABS: { key: string; label: string; statuses: string }[] = [
  { key: "all", label: "All", statuses: "" },
  { key: "draft", label: "Drafts", statuses: "draft,rejected" },
  { key: "pending", label: "Waiting for approval", statuses: "pending_approval" },
  { key: "scheduled", label: "Scheduled", statuses: "scheduled,approved" },
  { key: "published", label: "Published", statuses: "published,partially_published,publishing" },
  { key: "failed", label: "Failed", statuses: "failed" },
];

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300" },
  pending_approval: { label: "Waiting for approval", cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
  approved: { label: "Approved", cls: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
  rejected: { label: "Rejected", cls: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
  scheduled: { label: "Scheduled", cls: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  publishing: { label: "Publishing…", cls: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  published: { label: "Published", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  partially_published: { label: "Partly published", cls: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300" },
  failed: { label: "Failed", cls: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" },
};

export default function SocialPublishing() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { isAdmin, user } = usePermissionContext() as any;
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [composer, setComposer] = useState<{ open: boolean; post?: PublishPost | null }>({ open: false });
  const [rejecting, setRejecting] = useState<PublishPost | null>(null);
  const [reason, setReason] = useState("");
  const [scheduling, setScheduling] = useState<PublishPost | null>(null);
  const [when, setWhen] = useState("");

  const meta = useQuery<PublishMeta>({ queryKey: ["social-publish", "meta"], queryFn: () => socialService.getPublishMeta() as any });
  const statuses = TABS.find((t) => t.key === tab)?.statuses || "";
  const list = useQuery<any>({
    queryKey: ["social-publish", "list", statuses, search, page],
    queryFn: () => socialService.getPublishPosts({ status: statuses, search, page, limit: 15 }),
    // Keep checking while something is being published.
    refetchInterval: (q: any) => ((q.state.data?.posts || []).some((p: any) => p.status === "publishing") ? 4000 : false),
  });

  const act = useMutation({
    mutationFn: async ({ post, action, payload }: { post: PublishPost; action: string; payload?: any }) => {
      if (action === "delete") return socialService.deletePublishPost(post._id);
      return socialService.publishPostAction(post._id, action, payload);
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["social-publish"] });
      const msg: Record<string, string> = {
        publish: "Publishing started", approve: "Approved", reject: "Rejected", submit: "Sent for approval",
        schedule: "Post scheduled", unschedule: "Schedule removed", delete: "Post deleted",
      };
      toast({ title: tr(msg[v.action] || "Done") });
      setRejecting(null);
      setScheduling(null);
    },
    onError: (err: any) => {
      const problems: string[] = err?.response?.data?.problems || [];
      toast({ title: err?.message || tr("Action failed"), description: problems.join(" · ") || undefined, variant: "destructive" });
    },
  });

  const settings = useMutation({
    mutationFn: (requireApproval: boolean) => socialService.updatePublishSettings({ requireApproval }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["social-publish", "meta"] }),
    onError: (err: any) => toast({ title: err?.message || tr("Could not save"), variant: "destructive" }),
  });

  const m = meta.data;
  const can = m?.can || { create: false, publish: false, approve: false, reply: false };
  const approvalOn = !!m?.requireApproval && !can.approve;
  const posts: PublishPost[] = list.data?.posts || [];
  const counts: Record<string, number> = list.data?.counts || {};
  const pagination = list.data?.pagination || { page: 1, totalPages: 1, total: 0 };
  const myId = String(user?._id || "");
  const isMine = (p: PublishPost) => String(p.createdBy || "") === myId;
  const tabCount = (t: (typeof TABS)[number]) =>
    t.statuses ? t.statuses.split(",").reduce((n, s) => n + (counts[s] || 0), 0) : Object.values(counts).reduce((a, b) => a + b, 0);
  const mayPublish = (p: PublishPost) => can.publish && (!approvalOn || (!!p.approvedAt && ["approved", "failed", "partially_published"].includes(p.status)));

  return (
    <DashboardLayout>
      <div className="space-y-5 animate-fade-in pb-10">
        <SocialPageHeader
          icon={Send}
          title="Publishing"
          description="Write posts once and publish them to Facebook, Instagram, LinkedIn and YouTube — now, later or after approval."
          actions={
            <>
              {isAdmin && m && (
                <label className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  {tr("Require approval")}
                  <Switch checked={m.requireApproval} onCheckedChange={(v) => settings.mutate(v)} aria-label={tr("Require approval")} />
                </label>
              )}
              {can.create && (
                <Button onClick={() => setComposer({ open: true, post: null })} className="gap-1.5" disabled={!m}>
                  <Plus className="h-4 w-4" /> {tr("New post")}
                </Button>
              )}
            </>
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => { setTab(t.key); setPage(1); }}
              className={cn("rounded-full border px-3 py-1 text-xs transition-colors", tab === t.key ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted")}
            >
              {tr(t.label)} <span className="text-muted-foreground">({tabCount(t)})</span>
            </button>
          ))}
          <div className="ml-auto w-full sm:w-56">
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={tr("Search posts")} className="h-8" />
          </div>
        </div>

        {list.isLoading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{tr("Loading posts...")}</p>
        ) : posts.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">
            {tr("No posts here yet.")} {can.create && <Button variant="link" onClick={() => setComposer({ open: true, post: null })}>{tr("Create the first post")}</Button>}
          </CardContent></Card>
        ) : (
          <div className="space-y-3">
            {posts.map((p) => {
              const st = STATUS_STYLE[p.status] || STATUS_STYLE.draft;
              const text = composeText(p.text, p.hashtags || [], p.link || "");
              const editable = ["draft", "rejected", "pending_approval", "approved", "scheduled", "failed"].includes(p.status) && (isMine(p) || can.approve) && can.create;
              return (
                <Card key={p._id} className="shadow-sm" data-testid="publish-post">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", st.cls)}>
                          {p.status === "publishing" && <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />}
                          {tr(st.label)}
                        </span>
                        {p.status === "scheduled" && p.scheduledAt && (
                          <span className="flex items-center gap-1 text-xs text-violet-600"><CalendarClock className="h-3.5 w-3.5" /> {formatDateTime(p.scheduledAt)}</span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {tr("by")} {p.createdByName || "-"} · {formatDateTime(p.updatedAt)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {p.status === "pending_approval" && can.approve && (
                          <>
                            <Button size="sm" className="h-7 gap-1 text-xs" onClick={() => act.mutate({ post: p, action: "approve" })}><CheckCircle2 className="h-3.5 w-3.5" /> {tr("Approve")}</Button>
                            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => { setRejecting(p); setReason(""); }}><XCircle className="h-3.5 w-3.5" /> {tr("Reject")}</Button>
                          </>
                        )}
                        {["draft", "rejected"].includes(p.status) && approvalOn && isMine(p) && (
                          <Button size="sm" className="h-7 gap-1 text-xs" onClick={() => act.mutate({ post: p, action: "submit" })}><Send className="h-3.5 w-3.5" /> {tr("Submit for approval")}</Button>
                        )}
                        {["draft", "approved"].includes(p.status) && mayPublish(p) && (
                          <>
                            <Button size="sm" className="h-7 gap-1 text-xs" onClick={() => act.mutate({ post: p, action: "publish" })}><Send className="h-3.5 w-3.5" /> {tr("Publish now")}</Button>
                            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => { setScheduling(p); setWhen(""); }}><CalendarClock className="h-3.5 w-3.5" /> {tr("Schedule")}</Button>
                          </>
                        )}
                        {p.status === "scheduled" && (isMine(p) || can.publish || can.approve) && (
                          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => act.mutate({ post: p, action: "unschedule" })}><Clock3 className="h-3.5 w-3.5" /> {tr("Unschedule")}</Button>
                        )}
                        {["failed", "partially_published"].includes(p.status) && mayPublish(p) && (
                          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => act.mutate({ post: p, action: "publish" })}><RotateCw className="h-3.5 w-3.5" /> {tr("Retry")}</Button>
                        )}
                        {editable && (
                          <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => setComposer({ open: true, post: p })}><Pencil className="h-3.5 w-3.5" /> {tr("Edit")}</Button>
                        )}
                        {editable && (
                          <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive" aria-label={tr("Delete")}
                            onClick={() => window.confirm(tr("Delete this post from the CRM?")) && act.mutate({ post: p, action: "delete" })}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-3">
                      {p.media?.[0] && (p.media[0].type === "image"
                        ? <img src={p.media[0].url} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover" />
                        : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-muted text-[10px] text-muted-foreground">{tr("Video")}</div>)}
                      <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm">{text || <span className="text-muted-foreground">{tr("(no text)")}</span>}</p>
                    </div>

                    {p.status === "rejected" && p.rejectionReason && (
                      <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
                        {tr("Rejected by")} {p.rejectedByName}: {p.rejectionReason}
                      </p>
                    )}
                    {p.approvedByName && <p className="text-[11px] text-muted-foreground">{tr("Approved by")} {p.approvedByName}</p>}

                    {/* One row per account with its own result */}
                    <div className="flex flex-wrap gap-2">
                      {p.targets.map((t) => (
                        <div
                          key={String(t.socialAccountId)}
                          className={cn(
                            "flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
                            t.status === "failed" && "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10",
                            t.status === "published" && "border-emerald-200 dark:border-emerald-500/30"
                          )}
                          title={t.error || ""}
                        >
                          <PlatformLogo platform={t.platform} size={14} decorative />
                          <span className="truncate">{t.accountName}</span>
                          {t.status === "published" && t.permalink && (
                            <a href={t.permalink} target="_blank" rel="noreferrer" className="text-primary" aria-label={tr("Open")}><ExternalLink className="h-3 w-3" /></a>
                          )}
                          {t.status === "published" && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                          {t.status === "failed" && <span className="max-w-[320px] truncate text-red-700 dark:text-red-300">{t.error}</span>}
                          {t.status === "publishing" && <Loader2 className="h-3 w-3 animate-spin" />}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {posts.length > 0 && (
          <SocialPagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            noun="posts"
            canPrev={page > 1}
            canNext={page < pagination.totalPages}
            onPrev={() => setPage((x) => x - 1)}
            onNext={() => setPage((x) => x + 1)}
          />
        )}
      </div>

      {composer.open && m && (
        <SocialComposer key={composer.post?._id || "new"} open meta={m} post={composer.post} onClose={() => setComposer({ open: false })} />
      )}

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{tr("Reject post")}</DialogTitle></DialogHeader>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr("Why? The author sees this.")} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejecting(null)}>{tr("Cancel")}</Button>
            <Button variant="destructive" disabled={!reason.trim() || act.isPending} onClick={() => rejecting && act.mutate({ post: rejecting, action: "reject", payload: { reason } })}>{tr("Reject")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!scheduling} onOpenChange={(o) => !o && setScheduling(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{tr("Schedule post")}</DialogTitle></DialogHeader>
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label={tr("Publish at")} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setScheduling(null)}>{tr("Cancel")}</Button>
            <Button disabled={!when || act.isPending} onClick={() => scheduling && act.mutate({ post: scheduling, action: "schedule", payload: { scheduledAt: new Date(when).toISOString() } })}>{tr("Schedule")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
