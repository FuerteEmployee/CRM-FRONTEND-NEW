import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart3 } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { socialService } from "@/api/services/social.service";
import { MetricValue, PlatformBadge, SocialFiltersBar, formatDateTime } from "@/components/social/SocialShared";

export default function SocialAnalytics() {
  const [platform, setPlatform] = useState("all");
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["social-analytics", platform, period, from, to],
    queryFn: () => socialService.getAnalytics({ platform, period, from, to }),
  });

  const summary = data?.summary || {};
  const platformPerformance = data?.platformPerformance || [];
  const trends = data?.trends || [];

  const summaryCards = [
    { label: "Total Engagement", value: summary.totalEngagement },
    { label: "Views", value: summary.views },
    { label: "Likes", value: summary.likes },
    { label: "Comments", value: summary.comments },
    { label: "Shares", value: summary.shares },
    { label: "Reach", value: summary.reach },
    { label: "Impressions", value: summary.impressions },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-primary" /> Social Media Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Metrics reflect official platform API responses only. Unavailable metrics show N/A rather than 0.
          </p>
        </div>

        <SocialFiltersBar
          platform={platform}
          onPlatformChange={setPlatform}
          from={from}
          to={to}
          onFromChange={setFrom}
          onToChange={setTo}
          extra={
            <Select value={period} onValueChange={(v) => setPeriod(v as any)}>
              <SelectTrigger className="w-[150px]">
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

        {isLoading ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 7 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full" />
              ))}
            </div>
            <Skeleton className="h-80 w-full" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {summaryCards.map((c) => (
                <Card key={c.label}>
                  <CardHeader className="pb-1">
                    <CardTitle className="text-xs font-medium text-muted-foreground">{c.label}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      <MetricValue value={c.value} />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Engagement Trends ({period})</CardTitle>
                  <CardDescription>Likes, comments, and shares over time</CardDescription>
                </CardHeader>
                <CardContent className="h-72">
                  {trends.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No analytics data collected in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trends}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Area type="monotone" dataKey="likes" stroke="#e11d48" fill="#e11d48" fillOpacity={0.15} name="Likes" />
                        <Area type="monotone" dataKey="comments" stroke="#2563eb" fill="#2563eb" fillOpacity={0.15} name="Comments" />
                        <Area type="monotone" dataKey="shares" stroke="#16a34a" fill="#16a34a" fillOpacity={0.15} name="Shares" />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Platform Comparison</CardTitle>
                  <CardDescription>Engagement and views per platform</CardDescription>
                </CardHeader>
                <CardContent className="h-72">
                  {platformPerformance.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No platform metrics available.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={platformPerformance}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="platform" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="engagement" fill="#6366f1" name="Engagement" />
                        <Bar dataKey="views" fill="#0ea5e9" name="Views" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Platform-wise Metrics & Data Sources</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-4">Platform</th>
                      <th className="py-2 pr-4">Posts</th>
                      <th className="py-2 pr-4">Views</th>
                      <th className="py-2 pr-4">Likes</th>
                      <th className="py-2 pr-4">Comments</th>
                      <th className="py-2 pr-4">Shares</th>
                      <th className="py-2 pr-4">Reach</th>
                      <th className="py-2 pr-4">Impressions</th>
                      <th className="py-2 pr-4">Source</th>
                      <th className="py-2">Last Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {platformPerformance.map((row: any) => (
                      <tr key={row.platform} className="border-b last:border-0">
                        <td className="py-2.5 pr-4"><PlatformBadge platform={row.platform} /></td>
                        <td className="py-2.5 pr-4">{row.postsCount}</td>
                        <td className="py-2.5 pr-4"><MetricValue value={row.views} /></td>
                        <td className="py-2.5 pr-4"><MetricValue value={row.likes} /></td>
                        <td className="py-2.5 pr-4"><MetricValue value={row.comments} /></td>
                        <td className="py-2.5 pr-4"><MetricValue value={row.shares} /></td>
                        <td className="py-2.5 pr-4"><MetricValue value={row.reach} /></td>
                        <td className="py-2.5 pr-4"><MetricValue value={row.impressions} /></td>
                        <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                          {row.sources?.length ? row.sources.join(", ") : "—"}
                        </td>
                        <td className="py-2.5 text-xs text-muted-foreground">{formatDateTime(row.lastUpdatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
