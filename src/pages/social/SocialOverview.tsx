import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, AlertCircle, BarChart2, Eye, Heart, Link2, MessageSquare, Radio, Share2, Users } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import {
  ConnectionStatusBadge,
  PLATFORM_META,
  PlatformBadge,
  PlatformLogo,
  SOCIAL_PLATFORMS,
  SocialAccountAvatar,
  SocialEmptyActions,
  SocialEmptyState,
  SocialErrorState,
  SocialFiltersBar,
  SocialLastSync,
  SocialPageHeader,
  SocialStatCard,
  formatDateTime,
  isSocialPlatform,
} from "@/components/social/SocialShared";
import { tr } from "@/lib/i18nText";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateFilter } from "@/components/ui/date-filter";
import { ALL_DATES, dateFilterDays, type DateFilterValue } from "@/lib/dateRange";

export default function SocialOverview() {
  const [platform, setPlatform] = useState("all");
  const navigate = useNavigate();
  const [accountId, setAccountId] = useState("all");
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(ALL_DATES);

  // Days are India days: send exact +05:30 start/end so the server counts the same day.
  const days = dateFilterDays(dateFilter);
  const from = days ? `${days.from}T00:00:00.000+05:30` : "";
  const to = days ? `${days.to}T23:59:59.999+05:30` : "";

  const accountsQuery = useQuery({
    queryKey: ["social-accounts"],
    queryFn: () => socialService.getAccounts(),
  });
  const allAccounts: any[] = (accountsQuery.data as any)?.accounts || [];
  const pickableAccounts = allAccounts.filter(
    (a) => a.connectionStatus !== "disconnected" && (platform === "all" || a.platform === platform),
  );
  const selectedAccount = allAccounts.find((a) => a._id === accountId);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["social-overview", platform, accountId, from, to],
    queryFn: () =>
      socialService.getOverview({ platform, from, to, ...(accountId !== "all" ? { accountId } : {}) }),
  });

  const totals = data?.totals || {};
  const accounts = data?.accounts || [];
  const recentActivities = data?.recentActivities || [];

  // Each card opens the matching page with the same platform / page / dates.
  const go = (path: string, extra: Record<string, string> = {}) => {
    const q = new URLSearchParams();
    if (platform !== "all") q.set("platform", platform);
    if (accountId !== "all") q.set("accountId", accountId);
    if (days) { q.set("from", days.from); q.set("to", days.to); }
    for (const [k, v] of Object.entries(extra)) q.set(k, v);
    const s = q.toString();
    navigate(`/admin/social/${path}${s ? `?${s}` : ""}`);
  };

  const statCards = [
    { label: "Connected Accounts", value: totals.connectedAccounts ?? 0, sub: `${Number(totals.totalAccounts ?? 0).toLocaleString()} total linked`, icon: Link2, tone: "text-primary bg-primary/10", to: "accounts" },
    { label: "Posts Collected", value: totals.totalPosts ?? 0, icon: Share2, tone: "text-indigo-600 bg-indigo-500/10", to: "posts" },
    { label: "Comments Collected", value: totals.totalComments ?? 0, icon: MessageSquare, tone: "text-sky-600 bg-sky-500/10", to: "comments" },
    { label: "Total Views", metric: totals.totalViews, icon: Eye, tone: "text-emerald-600 bg-emerald-500/10", to: "analytics" },
    { label: "Total Likes & Reactions", metric: totals.totalLikes, icon: Heart, tone: "text-rose-600 bg-rose-500/10", to: "analytics" },
    { label: "Total Reach", metric: totals.totalReach, icon: Users, tone: "text-violet-600 bg-violet-500/10", to: "analytics" },
    { label: "Total Impressions", metric: totals.totalImpressions, icon: BarChart2, tone: "text-amber-600 bg-amber-500/10", to: "analytics" },
    { label: "Failed Syncs", value: totals.failedSyncCount ?? 0, icon: AlertCircle, tone: "text-red-600 bg-red-500/10", to: "sync", extra: { status: "failed" } },
  ];

  const visiblePlatforms = platform === "all" ? SOCIAL_PLATFORMS : SOCIAL_PLATFORMS.filter((p) => p === platform);
  const platformTiles = visiblePlatforms.map((p) => {
    const list = accounts.filter((a: any) => a.platform === p);
    const connected = list.filter((a: any) => a.connectionStatus === "connected").length;
    return { platform: p, total: list.length, connected };
  });

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <SocialPageHeader
          icon={Radio}
          title="Social Media Overview"
          description="Monitoring across Facebook Pages, Instagram, LinkedIn, and YouTube. Pick one page to see only its numbers."
          actions={<SocialLastSync value={totals.lastSyncedAt} />}
        />

        <SocialFiltersBar
          platform={platform}
          onPlatformChange={(v) => {
            setPlatform(v);
            // Keep the chosen page only if it belongs to the new platform.
            if (v !== "all" && selectedAccount && selectedAccount.platform !== v) setAccountId("all");
          }}
          extra={
            <>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger className="w-full sm:w-[240px]" aria-label={tr("Page / Account")}>
                  <SelectValue placeholder={tr("All Pages")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr("All Pages")}</SelectItem>
                  {pickableAccounts.map((a) => (
                    <SelectItem key={a._id} value={a._id}>
                      <span className="flex items-center gap-2">
                        <PlatformLogo platform={a.platform} size={14} decorative />
                        {a.accountName}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <DateFilter value={dateFilter} onChange={setDateFilter} field="Post date" />
            </>
          }
        />

        {selectedAccount && (
          <Card className="shadow-sm border-l-4" style={{ borderLeftColor: PLATFORM_META[selectedAccount.platform as keyof typeof PLATFORM_META]?.brandColor }} data-testid="overview-selected-account">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3 min-w-0">
                <SocialAccountAvatar platform={selectedAccount.platform} src={selectedAccount.profileImage} name={selectedAccount.accountName} size={44} />
                <div className="min-w-0">
                  <p className="font-semibold truncate">{selectedAccount.accountName}</p>
                  <p className="text-xs text-muted-foreground">
                    {tr("Showing this page only")} · {tr("Last synced:")} {formatDateTime(selectedAccount.lastSyncedAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <ConnectionStatusBadge status={selectedAccount.connectionStatus} />
                <button type="button" className="text-xs text-primary hover:underline" onClick={() => setAccountId("all")}>
                  {tr("Show all pages")}
                </button>
              </div>
            </CardContent>
          </Card>
        )}

        {isError ? (
          <SocialErrorState
            message={(error as any)?.message || "Failed to load social overview."}
            onRetry={() => refetch()}
            retrying={isFetching}
          />
        ) : isLoading ? (
          <div className="space-y-6">
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-[104px] w-full rounded-xl" />
              ))}
            </div>
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Skeleton className="h-72 w-full rounded-xl" />
              <Skeleton className="h-72 w-full rounded-xl" />
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {statCards.map((c) => (
                <SocialStatCard
                  key={c.label}
                  label={c.label}
                  icon={c.icon}
                  iconClassName={c.tone}
                  isMetric={"metric" in c}
                  metric={(c as any).metric}
                  value={(c as any).value}
                  sub={(c as any).sub}
                  onClick={() => go((c as any).to, (c as any).extra)}
                />
              ))}
            </div>

            <div className="grid gap-4 grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4">
              {platformTiles.map((t) => (
                <Card
                  key={t.platform}
                  className="shadow-sm border-l-4"
                  style={{ borderLeftColor: PLATFORM_META[t.platform].brandColor }}
                  data-testid={`platform-tile-${t.platform}`}
                >
                  <CardContent className="flex items-center gap-3 p-4">
                    <PlatformLogo platform={t.platform} size={32} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{PLATFORM_META[t.platform].label}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.total === 0
                          ? "Not connected"
                          : `${t.connected} of ${t.total} account${t.total === 1 ? "" : "s"} connected`}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">{tr("Account Connection Status")}</CardTitle>
                  <CardDescription>{tr("Live OAuth status and last successful sync per account")}</CardDescription>
                </CardHeader>
                <CardContent>
                  {accounts.length === 0 ? (
                    <SocialEmptyState
                      compact
                      showLogos
                      title="No social accounts connected yet."
                      description="Connect a Facebook Page, Instagram, LinkedIn or YouTube account to start monitoring."
                      action={<SocialEmptyActions showSync={false} />}
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {accounts.map((acc: any) => (
                        <div key={acc._id} className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted/30 transition-colors">
                          <div className="flex items-center gap-3 min-w-0">
                            <SocialAccountAvatar platform={acc.platform} src={acc.profileImage} name={acc.accountName} size={38} />
                            <div className="min-w-0">
                              <p className="font-medium text-sm truncate">{acc.accountName}</p>
                              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                {tr("Last synced:")} {formatDateTime(acc.lastSyncedAt)}
                              </p>
                            </div>
                          </div>
                          <ConnectionStatusBadge status={acc.connectionStatus} />
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">{tr("Recent Social Media Activities")}</CardTitle>
                  <CardDescription>{tr("Detected posts, comments, syncs, and employee monitoring actions")}</CardDescription>
                </CardHeader>
                <CardContent>
                  {recentActivities.length === 0 ? (
                    <SocialEmptyState compact icon={Activity} title="No activity recorded yet." description="Activity appears here after the first sync or staff action." />
                  ) : (
                    <div className="space-y-1 max-h-[360px] overflow-y-auto pr-1">
                      {recentActivities.map((act: any) => (
                        <div key={act._id} className="flex items-start gap-3 rounded-md px-2 py-2 hover:bg-muted/30">
                          <span className="mt-0.5">
                            <PlatformLogo platform={isSocialPlatform(act.platform) ? act.platform : "system"} size={20} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium truncate">{act.description || act.actionType}</p>
                            <p className="text-xs text-muted-foreground">
                              {act.employeeName || "System"} · {formatDateTime(act.timestamp)}
                            </p>
                          </div>
                          {isSocialPlatform(act.platform) && <PlatformBadge platform={act.platform} className="hidden sm:inline-flex shrink-0" />}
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
