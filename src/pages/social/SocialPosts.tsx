import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExternalLink, Eye, FileText, Heart, MessageSquare, Share2, Users } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import {
  MetricValue,
  PlatformBadge,
  PlatformLogo,
  SocialEmptyActions,
  SocialEmptyState,
  SocialErrorState,
  SocialFiltersBar,
  SocialPageHeader,
  SocialPagination,
  formatDateTime,
} from "@/components/social/SocialShared";
import { tr } from "@/lib/i18nText";
import { useRuleFilter, ruleFilterParams, type FilterField } from "@/components/ui/rule-filter";

// "Filter" button fields (server whitelist: POST_FILTER_FIELDS in postController).
const POST_FILTER_FIELDS: FilterField[] = [
  { key: "caption", label: "Caption", type: "text" },
  { key: "accountName", label: "Page / Account", type: "text" },
  { key: "platform", label: "Platform", type: "select", options: [
    { value: "facebook", label: "Facebook" }, { value: "instagram", label: "Instagram" },
    { value: "linkedin", label: "LinkedIn" }, { value: "youtube", label: "YouTube" },
  ] },
  { key: "mediaType", label: "Media Type", type: "text" },
  { key: "authorName", label: "Author", type: "text" },
  { key: "externalPostId", label: "Post ID", type: "text" },
  { key: "publishedAt", label: "Post Date", type: "date" },
  { key: "likes", label: "Likes", type: "number" },
  { key: "comments", label: "Comments", type: "number" },
  { key: "shares", label: "Shares", type: "number" },
  { key: "views", label: "Views", type: "number" },
  { key: "reach", label: "Reach", type: "number" },
  { key: "impressions", label: "Impressions", type: "number" },
  { key: "posted_today", label: "Posted today", type: "preset" },
  { key: "no_caption", label: "No caption", type: "preset" },
];

export default function SocialPosts() {
  // Analytics drill-down links pass ?platform=&from=&to= as starting filters.
  const [params] = useSearchParams();
  const [platform, setPlatform] = useState(params.get("platform") || "all");
  const [accountId, setAccountId] = useState(params.get("accountId") || "all");
  const [from, setFrom] = useState(params.get("from") || "");
  const [to, setTo] = useState(params.get("to") || "");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"latest" | "oldest">("latest");
  const [page, setPage] = useState(1);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [ruleFilter, setRuleFilter] = useRuleFilter("social-posts");

  const accountsQuery = useQuery({
    queryKey: ["social-accounts"],
    queryFn: () => socialService.getAccounts(),
  });

  const postsQuery = useQuery({
    queryKey: ["social-posts", platform, accountId, from, to, search, sort, page, ruleFilter],
    queryFn: () => socialService.getPosts({ platform, accountId, from, to, search, sort, page, limit: 12, ...ruleFilterParams(ruleFilter) }),
  });

  const detailQuery = useQuery({
    queryKey: ["social-post-detail", selectedPostId],
    queryFn: () => socialService.getPostById(selectedPostId!),
    enabled: !!selectedPostId,
  });

  const posts = postsQuery.data?.posts || [];
  const pagination = postsQuery.data?.pagination || { page: 1, totalPages: 1, total: 0 };
  const accounts = accountsQuery.data?.accounts || [];
  const hasFilters = platform !== "all" || accountId !== "all" || !!from || !!to || !!search || !!ruleFilter?.rules.length;

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <SocialPageHeader
          icon={Share2}
          title="Published Posts Monitor"
          description="Read-only archive of published posts accessible via approved platform APIs."
        />

        <SocialFiltersBar
          platform={platform}
          onPlatformChange={(v) => {
            setPlatform(v);
            setPage(1);
          }}
          from={from}
          to={to}
          onFromChange={(v) => {
            setFrom(v);
            setPage(1);
          }}
          onToChange={(v) => {
            setTo(v);
            setPage(1);
          }}
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          searchPlaceholder="Search caption or post ID..."
          ruleFilter={{ moduleKey: "social-posts", fields: POST_FILTER_FIELDS, value: ruleFilter, onChange: (v) => { setRuleFilter(v); setPage(1); } }}
          extra={
            <>
              <Select
                value={accountId}
                onValueChange={(v) => {
                  setAccountId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-[210px]" aria-label={tr("Account")}>
                  <SelectValue placeholder={tr("All Accounts")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr("All Accounts")}</SelectItem>
                  {accounts.map((a: any) => (
                    <SelectItem key={a._id} value={a._id}>
                      <span className="flex items-center gap-2">
                        <PlatformLogo platform={a.platform} size={14} decorative />
                        {a.accountName} ({a.platform})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={(v) => setSort(v as "latest" | "oldest")}>
                <SelectTrigger className="w-full sm:w-[140px]" aria-label={tr("Sort")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="latest">{tr("Latest first")}</SelectItem>
                  <SelectItem value="oldest">{tr("Oldest first")}</SelectItem>
                </SelectContent>
              </Select>
            </>
          }
        />

        {postsQuery.isError ? (
          <SocialErrorState
            message={(postsQuery.error as any)?.message || "Failed to load posts."}
            onRetry={() => postsQuery.refetch()}
            retrying={postsQuery.isFetching}
          />
        ) : postsQuery.isLoading ? (
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="overflow-hidden">
                <Skeleton className="h-40 w-full rounded-none" />
                <div className="space-y-2 p-4">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-12 w-full" />
                </div>
              </Card>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="p-0">
              {hasFilters ? (
                <SocialEmptyState
                  icon={FileText}
                  title="No posts found for the selected filters."
                  description="Try a different platform, account or date range."
                />
              ) : (
                <SocialEmptyState
                  showLogos
                  title="No posts synced yet — connect an account or run a sync"
                  description="Published posts from your connected Facebook Pages, Instagram, LinkedIn and YouTube accounts appear here."
                  action={<SocialEmptyActions />}
                />
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((p: any) => (
              <Card key={p._id} className="flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div>
                  {p.mediaUrl && (
                    <div className="relative h-44 w-full bg-muted overflow-hidden">
                      <img src={p.mediaUrl} alt={p.accountName} className="h-full w-full object-cover" loading="lazy" />
                      <span className="absolute left-2 top-2 rounded-full bg-background/90 p-1 shadow" style={{ lineHeight: 0 }}>
                        <PlatformLogo platform={p.platform} size={18} decorative />
                      </span>
                    </div>
                  )}
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <PlatformBadge platform={p.platform} />
                      <span className="text-[11px] text-muted-foreground whitespace-nowrap">{formatDateTime(p.publishedAt)}</span>
                    </div>
                    <CardTitle className="text-sm font-semibold truncate pt-1">{p.accountName}</CardTitle>
                    <p className="text-[11px] text-muted-foreground truncate">{tr("ID:")} {p.externalPostId}</p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-foreground line-clamp-3 whitespace-pre-line break-words">
                      {p.caption || <span className="italic text-muted-foreground">{tr("No caption")}</span>}
                    </p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs rounded-md bg-muted/40 p-2.5">
                      <div className="flex items-center gap-1.5">
                        <Heart className="h-3.5 w-3.5 text-rose-500 shrink-0" /> {tr("Likes:")} <MetricValue value={p.metrics?.likes} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MessageSquare className="h-3.5 w-3.5 text-blue-500 shrink-0" /> {tr("Comments:")} <MetricValue value={p.metrics?.comments} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5 text-emerald-600 shrink-0" /> {tr("Views:")} <MetricValue value={p.metrics?.views} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-violet-500 shrink-0" />
                        <span>
                          {tr("Reach:")} <MetricValue value={p.metrics?.reach} /> {tr("/ Imp:")} <MetricValue value={p.metrics?.impressions} />
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </div>
                <div className="px-6 pb-4 pt-3 flex items-center justify-between gap-2 border-t text-xs">
                  <span className="text-muted-foreground truncate">{tr("Synced:")} {formatDateTime(p.lastSyncedAt)}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => setSelectedPostId(p._id)}>
                      {tr("Details")}
                    </Button>
                    {p.permalink && (
                      <Button size="sm" variant="ghost" asChild>
                        <a href={p.permalink} target="_blank" rel="noreferrer" aria-label={tr("Open original post")}>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {!postsQuery.isError && (posts.length > 0 || page > 1) && (
          <SocialPagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            noun="posts"
            canPrev={page > 1}
            canNext={page < pagination.totalPages}
            onPrev={() => setPage((p) => p - 1)}
            onNext={() => setPage((p) => p + 1)}
          />
        )}

        <Dialog open={!!selectedPostId} onOpenChange={(o) => !o && setSelectedPostId(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{tr("Post Details")}</DialogTitle>
              <DialogDescription>{tr("Read-only post content and the comments synced for it.")}</DialogDescription>
            </DialogHeader>
            {detailQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : detailQuery.isError ? (
              <SocialErrorState
                message={(detailQuery.error as any)?.message || "Failed to load post details."}
                onRetry={() => detailQuery.refetch()}
                retrying={detailQuery.isFetching}
              />
            ) : detailQuery.data?.post ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PlatformBadge platform={detailQuery.data.post.platform} />
                    <span className="font-semibold text-sm truncate">{detailQuery.data.post.accountName}</span>
                  </div>
                  <Badge variant="outline">{tr("Publisher:")} {detailQuery.data.post.authorName || "Unknown / External"}</Badge>
                </div>
                <p className="text-sm whitespace-pre-line break-words rounded-md bg-muted/30 p-3">
                  {detailQuery.data.post.caption || "No caption"}
                </p>
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">
                    {tr("Collected Comments (")}{detailQuery.data.comments?.length || 0})
                  </h4>
                  {(detailQuery.data.comments || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">{tr("No comments synced for this post yet.")}</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {detailQuery.data.comments.map((c: any) => (
                        <div key={c._id} className="rounded-md border p-2.5 text-xs">
                          <div className="flex justify-between gap-2 font-medium">
                            <span className="truncate">{c.commenter?.name || "Unknown / External"}</span>
                            <span className="text-muted-foreground whitespace-nowrap">{formatDateTime(c.commentCreatedAt)}</span>
                          </div>
                          <p className="mt-1 break-words">{c.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
