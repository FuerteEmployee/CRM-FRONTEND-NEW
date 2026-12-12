import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ExternalLink, MessageSquare, RefreshCw } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import { PlatformBadge, SocialFiltersBar, formatDateTime } from "@/components/social/SocialShared";

export default function SocialComments() {
  const [platform, setPlatform] = useState("all");
  const [postId, setPostId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["social-comments", platform, postId, search, page],
    queryFn: () => socialService.getComments({ platform, postId, search, page, limit: 20 }),
  });

  const comments = data?.comments || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <MessageSquare className="h-6 w-6 text-primary" /> Comments Monitor
            </h1>
            <p className="text-sm text-muted-foreground">
              Read-only comment stream across connected social accounts (reply/moderation disabled).
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Last sync: {formatDateTime(data?.lastSyncedAt)}</span>
          </div>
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
            <Input
              placeholder="Filter by external Post ID..."
              value={postId}
              onChange={(e) => {
                setPostId(e.target.value);
                setPage(1);
              }}
              className="w-[210px]"
            />
          }
        />

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : comments.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No comments collected for the selected filters.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {comments.map((c: any) => (
              <Card key={c._id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PlatformBadge platform={c.platform} />
                      <span className="font-semibold text-sm">{c.commenter?.name || "Unknown / External"}</span>
                      <span className="text-xs text-muted-foreground">ID: {c.externalCommentId}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatDateTime(c.commentCreatedAt)}</span>
                      {c.permalink && (
                        <a href={c.permalink} target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                          Open <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <p className="text-sm">{c.text}</p>
                  <div className="text-xs text-muted-foreground">
                    Post: {c.postId?.accountName || "Account"} · {c.postId?.caption ? c.postId.caption.slice(0, 90) : c.externalPostId}
                  </div>
                  {(c.replies || []).length > 0 && (
                    <div className="mt-2 pl-4 border-l-2 space-y-2">
                      {c.replies.map((r: any) => (
                        <div key={r._id} className="text-xs bg-muted/40 rounded-md p-2">
                          <div className="flex justify-between font-medium">
                            <span>{r.commenter?.name || "Unknown / External"}</span>
                            <span className="text-muted-foreground">{formatDateTime(r.commentCreatedAt)}</span>
                          </div>
                          <p className="mt-0.5">{r.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} comments)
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
      </div>
    </DashboardLayout>
  );
}
