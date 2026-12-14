import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, BarChart3, Eye, Heart, LineChart, MessageSquare, Repeat2, Users, BarChart2 } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { socialService } from "@/api/services/social.service";
import { formatDate } from "@/lib/dateFormat";
import {
  MetricValue,
  PlatformBadge,
  PlatformLogo,
  SocialEmptyState,
  SocialErrorState,
  SocialFiltersBar,
  SocialPageHeader,
  SocialStatCard,
  formatDateTime,
  platformColor,
  platformLabel,
} from "@/components/social/SocialShared";

const formatNumber = (v: any) =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "N/A" : Number(v).toLocaleString();

const compactNumber = (v: any) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
};

const formatPeriodLabel = (value: string, period: string) => {
  if (!value) return value;
  if (period === "monthly" && /^\d{4}-\d{2}$/.test(value)) {
    const [y, m] = value.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return period === "weekly" ? `Wk of ${formatDate(value)}` : formatDate(value);
  }
  return value;
};

const TREND_SERIES = [
  { key: "likes", name: "Likes", color: "#e11d48" },
  { key: "comments", name: "Comments", color: "#2563eb" },
  { key: "shares", name: "Shares", color: "#16a34a" },
];

const tooltipStyle = {
  borderRadius: 8,
  border: "1px solid hsl(var(--border))",
  background: "hsl(var(--popover))",
  color: "hsl(var(--popover-foreground))",
  fontSize: 12,
};

export default function SocialAnalytics() {
  const [platform, setPlatform] = useState("all");
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["social-analytics", platform, period, from, to],
    queryFn: () => socialService.getAnalytics({ platform, period, from, to }),
  });

  const summary = data?.summary || {};
  const platformPerformance = data?.platformPerformance || [];
  const trends = data?.trends || [];
  const chartRows = platformPerformance.map((row: any) => ({ ...row, label: platformLabel(row.platform) }));

  const summaryCards = [
    { label: "Total Engagement", value: summary.totalEngagement, icon: Activity, tone: "text-primary bg-primary/10" },
    { label: "Views", value: summary.views, icon: Eye, tone: "text-emerald-600 bg-emerald-500/10" },
    { label: "Likes", value: summary.likes, icon: Heart, tone: "text-rose-600 bg-rose-500/10" },
    { label: "Comments", value: summary.comments, icon: MessageSquare, tone: "text-blue-600 bg-blue-500/10" },
    { label: "Shares", value: summary.shares, icon: Repeat2, tone: "text-green-600 bg-green-500/10" },
    { label: "Reach", value: summary.reach, icon: Users, tone: "text-violet-600 bg-violet-500/10" },
    { label: "Impressions", value: summary.impressions, icon: BarChart2, tone: "text-amber-600 bg-amber-500/10" },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <SocialPageHeader
          icon={BarChart3}
          title="Social Media Analytics"
          description="Metrics reflect official platform API responses only. Unavailable metrics show N/A rather than 0."
        />

        <SocialFiltersBar
          platform={platform}
          onPlatformChange={setPlatform}
          from={from}
          to={to}
          onFromChange={setFrom}
          onToChange={setTo}
          extra={
            <Select value={period} onValueChange={(v) => setPeriod(v as any)}>
              <SelectTrigger className="w-full sm:w-[150px]" aria-label="Period">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
          }
        />

        {isError ? (
          <SocialErrorState
            message={(error as any)?.message || "Failed to load analytics."}
            onRetry={() => refetch()}
            retrying={isFetching}
          />
        ) : isLoading ? (
          <div className="space-y-6">
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 7 }).map((_, i) => (
                <Skeleton key={i} className="h-[104px] w-full rounded-xl" />
              ))}
            </div>
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-32 w-full rounded-xl" />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Skeleton className="h-80 w-full rounded-xl" />
              <Skeleton className="h-80 w-full rounded-xl" />
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {summaryCards.map((c) => (
                <SocialStatCard key={c.label} label={c.label} icon={c.icon} iconClassName={c.tone} isMetric metric={c.value} />
              ))}
            </div>

            {platformPerformance.length > 0 && (
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                {platformPerformance.map((row: any) => (
                  <Card
                    key={row.platform}
                    className="shadow-sm border-t-4"
                    style={{ borderTopColor: platformColor(row.platform) }}
                    data-testid={`analytics-platform-${row.platform}`}
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <PlatformLogo platform={row.platform} size={26} />
                          <span className="text-sm font-semibold">{platformLabel(row.platform)}</span>
                        </div>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {Number(row.postsCount || 0).toLocaleString()} posts
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-md bg-muted/40 py-1.5">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Engagement</p>
                          <p className="text-sm font-semibold tabular-nums"><MetricValue value={row.engagement} /></p>
                        </div>
                        <div className="rounded-md bg-muted/40 py-1.5">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Views</p>
                          <p className="text-sm font-semibold tabular-nums"><MetricValue value={row.views} /></p>
                        </div>
                        <div className="rounded-md bg-muted/40 py-1.5">
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Reach</p>
                          <p className="text-sm font-semibold tabular-nums"><MetricValue value={row.reach} /></p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="shadow-sm min-w-0">
                <CardHeader>
                  <CardTitle className="text-base">Engagement Trends ({period})</CardTitle>
                  <CardDescription>Likes, comments, and shares over time</CardDescription>
                </CardHeader>
                <CardContent className="h-80">
                  {trends.length === 0 ? (
                    <SocialEmptyState
                      compact
                      icon={LineChart}
                      title="No analytics data collected in this range."
                      description="Try a wider date range, or run a sync from Sync Management."
                    />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <defs>
                          {TREND_SERIES.map((s) => (
                            <linearGradient key={s.key} id={`trend-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                              <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                        <XAxis
                          dataKey="period"
                          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          tickFormatter={(v) => formatPeriodLabel(v, period)}
                          tickLine={false}
                          axisLine={false}
                          minTickGap={16}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                          tickFormatter={compactNumber}
                          tickLine={false}
                          axisLine={false}
                          width={44}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={tooltipStyle}
                          labelFormatter={(v) => formatPeriodLabel(String(v), period)}
                          formatter={(value: any, name: any) => [formatNumber(value), name]}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                        {TREND_SERIES.map((s) => (
                          <Area
                            key={s.key}
                            type="monotone"
                            dataKey={s.key}
                            stroke={s.color}
                            strokeWidth={2}
                            fill={`url(#trend-${s.key})`}
                            name={s.name}
                            connectNulls
                          />
                        ))}
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card className="shadow-sm min-w-0">
                <CardHeader>
                  <CardTitle className="text-base">Platform Comparison</CardTitle>
                  <CardDescription>Engagement (solid) and views (light) per platform, in each brand colour</CardDescription>
                </CardHeader>
                <CardContent className="h-80 flex flex-col">
                  {platformPerformance.length === 0 ? (
                    <SocialEmptyState compact showLogos title="No platform metrics available." />
                  ) : (
                    <>
                      <div className="flex-1 min-h-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartRows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barGap={4}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis
                              dataKey="label"
                              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                              tickLine={false}
                              axisLine={false}
                            />
                            <YAxis
                              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                              tickFormatter={compactNumber}
                              tickLine={false}
                              axisLine={false}
                              width={44}
                              allowDecimals={false}
                            />
                            <Tooltip
                              contentStyle={tooltipStyle}
                              cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                              formatter={(value: any, name: any) => [formatNumber(value), name]}
                            />
                            <Bar dataKey="engagement" name="Engagement" radius={[4, 4, 0, 0]} maxBarSize={36}>
                              {chartRows.map((row: any) => (
                                <Cell key={`eng-${row.platform}`} fill={platformColor(row.platform)} />
                              ))}
                            </Bar>
                            <Bar dataKey="views" name="Views" radius={[4, 4, 0, 0]} maxBarSize={36}>
                              {chartRows.map((row: any) => (
                                <Cell key={`views-${row.platform}`} fill={platformColor(row.platform)} fillOpacity={0.4} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-3 text-xs text-muted-foreground" data-testid="platform-legend">
                        {chartRows.map((row: any) => (
                          <span key={row.platform} className="inline-flex items-center gap-1.5">
                            <PlatformLogo platform={row.platform} size={14} decorative />
                            {row.label}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Platform-wise Metrics & Data Sources</CardTitle>
                <CardDescription>Totals from synced posts plus account-level insights where the platform provides them</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {platformPerformance.length === 0 ? (
                  <SocialEmptyState compact title="No platform metrics available." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[860px] text-sm">
                      <thead className="bg-muted/40">
                        <tr className="border-b text-left text-xs text-muted-foreground">
                          <th className="py-2.5 px-4 font-medium">Platform</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Posts</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Views</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Likes</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Comments</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Shares</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Reach</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Impressions</th>
                          <th className="py-2.5 pr-4 font-medium">Source</th>
                          <th className="py-2.5 pr-4 font-medium">Last Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {platformPerformance.map((row: any) => (
                          <tr key={row.platform} className="border-b last:border-0 hover:bg-muted/30">
                            <td className="py-2.5 px-4"><PlatformBadge platform={row.platform} /></td>
                            <td className="py-2.5 pr-4 text-right tabular-nums">{Number(row.postsCount || 0).toLocaleString()}</td>
                            <td className="py-2.5 pr-4 text-right tabular-nums"><MetricValue value={row.views} /></td>
                            <td className="py-2.5 pr-4 text-right tabular-nums"><MetricValue value={row.likes} /></td>
                            <td className="py-2.5 pr-4 text-right tabular-nums"><MetricValue value={row.comments} /></td>
                            <td className="py-2.5 pr-4 text-right tabular-nums"><MetricValue value={row.shares} /></td>
                            <td className="py-2.5 pr-4 text-right tabular-nums"><MetricValue value={row.reach} /></td>
                            <td className="py-2.5 pr-4 text-right tabular-nums"><MetricValue value={row.impressions} /></td>
                            <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                              {row.sources?.length ? row.sources.join(", ") : "—"}
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(row.lastUpdatedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
