import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, BarChart2, Eye, Heart, Link2, MessageSquare, Radio, RefreshCw, Share2, Users } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import {
  ConnectionStatusBadge,
  MetricValue,
  PlatformBadge,
  SocialFiltersBar,
  formatDateTime,
} from "@/components/social/SocialShared";

export default function SocialOverview() {
  const [platform, setPlatform] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["social-overview", platform, from, to],
    queryFn: () => socialService.getOverview({ platform, from, to }),
  });

  const totals = data?.totals || {};
  const accounts = data?.accounts || [];
  const recentActivities = data?.recentActivities || [];

  const statCards = [
    { label: "Connected Accounts", value: totals.connectedAccounts ?? 0, sub: `${totals.totalAccounts ?? 0} total linked`, icon: Link2 },
    { label: "Posts Collected", value: totals.totalPosts ?? 0, icon: Share2 },
    { label: "Comments Collected", value: totals.totalComments ?? 0, icon: MessageSquare },
    { label: "Total Views", metric: totals.totalViews, icon: Eye },
    { label: "Total Likes & Reactions", metric: totals.totalLikes, icon: Heart },
    { label: "Total Reach", metric: totals.totalReach, icon: Users },
    { label: "Total Impressions", metric: totals.totalImpressions, icon: BarChart2 },
    { label: "Failed Syncs", value: totals.failedSyncCount ?? 0, icon: AlertCircle },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Radio className="h-6 w-6 text-primary" /> Social Media Overview
            </h1>
            <p className="text-sm text-muted-foreground">
              Read-only monitoring across Facebook Pages, Instagram, LinkedIn, and YouTube.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Last sync: {formatDateTime(totals.lastSyncedAt)}</span>
          </div>
        </div>

        <SocialFiltersBar
          platform={platform}
          onPlatformChange={setPlatform}
          from={from}
          to={to}
          onFromChange={setFrom}
          onToChange={setTo}
        />

        {isError ? (
          <Card className="border-destructive/40">
            <CardContent className="py-6 text-sm text-destructive">
              {(error as any)?.message || "Failed to load social overview."}
            </CardContent>
          </Card>
        ) : isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {statCards.map((c) => {
                const Icon = c.icon;
                return (
                  <Card key={c.label}>
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                      <CardTitle className="text-xs font-medium text-muted-foreground">{c.label}</CardTitle>
                      <Icon className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">
                        {"metric" in c ? <MetricValue value={c.metric} /> : Number(c.value).toLocaleString()}
                      </div>
                      {c.sub && <p className="text-xs text-muted-foreground mt-1">{c.sub}</p>}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Account Connection Status</CardTitle>
                  <CardDescription>Live OAuth status and last successful sync per account</CardDescription>
                </CardHeader>
                <CardContent>
                  {accounts.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">
                      No social accounts connected yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {accounts.map((acc: any) => (
                        <div key={acc._id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm truncate">{acc.accountName}</span>
                              <PlatformBadge platform={acc.platform} />
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Last synced: {formatDateTime(acc.lastSyncedAt)}
                            </p>
                          </div>
                          <ConnectionStatusBadge status={acc.connectionStatus} />
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recent Social Media Activities</CardTitle>
                  <CardDescription>Detected posts, comments, syncs, and employee monitoring actions</CardDescription>
                </CardHeader>
                <CardContent>
                  {recentActivities.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">No activity recorded yet.</p>
                  ) : (
                    <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                      {recentActivities.map((act: any) => (
                        <div key={act._id} className="flex items-start justify-between gap-3 border-b pb-2.5 last:border-0">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{act.description || act.actionType}</p>
                            <p className="text-xs text-muted-foreground">
                              {act.employeeName || "System"} · {formatDateTime(act.timestamp)}
                            </p>
                          </div>
                          <Badge variant="secondary" className="shrink-0 text-[10px]">
                            {act.platform}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
