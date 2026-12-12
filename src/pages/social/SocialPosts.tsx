import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExternalLink, Eye, Heart, MessageSquare, Share2 } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import { MetricValue, PlatformBadge, SocialFiltersBar, formatDateTime } from "@/components/social/SocialShared";

export default function SocialPosts() {
  const [platform, setPlatform] = useState("all");
  const [accountId, setAccountId] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"latest" | "oldest">("latest");
  const [page, setPage] = useState(1);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["social-accounts"],
    queryFn: () => socialService.getAccounts(),
  });

  const postsQuery = useQuery({
    queryKey: ["social-posts", platform, accountId, from, to, search, sort, page],
    queryFn: () => socialService.getPosts({ platform, accountId, from, to, search, sort, page, limit: 12 }),
  });

  const detailQuery = useQuery({
    queryKey: ["social-post-detail", selectedPostId],
    queryFn: () => socialService.getPostById(selectedPostId!),
    enabled: !!selectedPostId,
  });

  const posts = postsQuery.data?.posts || [];
  const pagination = postsQuery.data?.pagination || { page: 1, totalPages: 1, total: 0 };
  const accounts = accountsQuery.data?.accounts || [];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Share2 className="h-6 w-6 text-primary" /> Published Posts Monitor
          </h1>
          <p className="text-sm text-muted-foreground">
            Read-only archive of published posts accessible via approved platform APIs.
          </p>
        </div>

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
          extra={
            <>
              <Select
                value={accountId}
                onValueChange={(v) => {
                  setAccountId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[190px]">
                  <SelectValue placeholder="All Accounts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Accounts</SelectItem>
                  {accounts.map((a: any) => (
                    <SelectItem key={a._id} value={a._id}>
                      {a.accountName} ({a.platform})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={(v) => setSort(v as "latest" | "oldest")}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="latest">Latest first</SelectItem>
                  <SelectItem value="oldest">Oldest first</SelectItem>
                </SelectContent>
              </Select>
            </>
          }
        />

        {postsQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full rounded-xl" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No posts found for the selected filters.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((p: any) => (
              <Card key={p._id} className="flex flex-col justify-between overflow-hidden">
                <div>
                  {p.mediaUrl && (
                    <div className="h-44 w-full bg-muted overflow-hidden">
                      <img src={p.mediaUrl} alt={p.accountName} className="h-full w-full object-cover" />
                    </div>
                  )}
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <PlatformBadge platform={p.platform} />
                      <span className="text-[11px] text-muted-foreground">{formatDateTime(p.publishedAt)}</span>
                    </div>
                    <CardTitle className="text-sm font-semibold truncate">{p.accountName}</CardTitle>
                    <p className="text-[11px] text-muted-foreground">ID: {p.externalPostId}</p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-foreground line-clamp-3 whitespace-pre-line">
                      {p.caption || <span className="italic text-muted-foreground">No caption</span>}
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-xs rounded-md bg-muted/40 p-2.5">
                      <div className="flex items-center gap-1.5">
                        <Heart className="h-3.5 w-3.5 text-rose-500" /> Likes: <MetricValue value={p.metrics?.likes} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MessageSquare className="h-3.5 w-3.5 text-blue-500" /> Comments: <MetricValue value={p.metrics?.comments} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5 text-emerald-600" /> Views: <MetricValue value={p.metrics?.views} />
                      </div>
                      <div>
                        Reach: <MetricValue value={p.metrics?.reach} /> / Imp: <MetricValue value={p.metrics?.impressions} />
                      </div>
                    </div>
                  </CardContent>
                </div>
                <div className="px-6 pb-4 pt-2 flex items-center justify-between gap-2 border-t text-xs">
                  <span className="text-muted-foreground truncate">Synced: {formatDateTime(p.lastSyncedAt)}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => setSelectedPostId(p._id)}>
                      Details
                    </Button>
                    {p.permalink && (
                      <Button size="sm" variant="ghost" asChild>
                        <a href={p.permalink} target="_blank" rel="noreferrer" aria-label="Open original post">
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

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} posts)
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>

        <Dialog open={!!selectedPostId} onOpenChange={(o) => !o && setSelectedPostId(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Post Details</DialogTitle>
            </DialogHeader>
            {detailQuery.isLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : detailQuery.data?.post ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PlatformBadge platform={detailQuery.data.post.platform} />
                    <span className="font-semibold text-sm">{detailQuery.data.post.accountName}</span>
                  </div>
                  <Badge variant="outline">Publisher: {detailQuery.data.post.authorName || "Unknown / External"}</Badge>
                </div>
                <p className="text-sm whitespace-pre-line">{detailQuery.data.post.caption || "No caption"}</p>
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold">
                    Collected Comments ({detailQuery.data.comments?.length || 0})
                  </h4>
                  {(detailQuery.data.comments || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">No comments synced for this post yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {detailQuery.data.comments.map((c: any) => (
                        <div key={c._id} className="rounded-md border p-2.5 text-xs">
                          <div className="flex justify-between font-medium">
                            <span>{c.commenter?.name || "Unknown / External"}</span>
                            <span className="text-muted-foreground">{formatDateTime(c.commentCreatedAt)}</span>
                          </div>
                          <p className="mt-1">{c.text}</p>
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
