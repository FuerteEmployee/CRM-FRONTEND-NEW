import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { socialService } from "@/api/services/social.service";
import { PlatformBadge, SocialFiltersBar, formatDateTime } from "@/components/social/SocialShared";

const ACTION_OPTIONS = [
  { value: "all", label: "All Actions" },
  { value: "account_connected", label: "Account Connected" },
  { value: "account_reconnected", label: "Account Reconnected" },
  { value: "account_disconnected", label: "Account Disconnected" },
  { value: "post_viewed", label: "Post Viewed" },
  { value: "comments_viewed", label: "Comments Viewed" },
  { value: "analytics_opened", label: "Analytics Opened" },
  { value: "manual_sync", label: "Manual Sync" },
  { value: "posts_detected", label: "Posts Detected" },
  { value: "comments_detected", label: "Comments Detected" },
  { value: "analytics_synced", label: "Analytics Synced" },
  { value: "token_expired", label: "Token Expired" },
  { value: "api_error", label: "API Error" },
];

export function SocialActivityTable({
  title,
  subtitle,
  icon,
  onlyEmployees = false,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onlyEmployees?: boolean;
}) {
  const [platform, setPlatform] = useState("all");
  const [actionType, setActionType] = useState("all");
  const [employeeId, setEmployeeId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["social-activities", onlyEmployees, platform, actionType, employeeId, from, to, page],
    queryFn: () =>
      socialService.getActivities({
        onlyEmployees: onlyEmployees ? "true" : undefined,
        platform,
        actionType,
        employeeId: employeeId.trim() || undefined,
        from,
        to,
        page,
        limit: 25,
      }),
  });

  const activities = data?.activities || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            {icon} {title}
          </h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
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
          extra={
            <>
              <Select
                value={actionType}
                onValueChange={(v) => {
                  setActionType(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[190px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTION_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Filter by Employee ID..."
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value);
                  setPage(1);
                }}
                className="w-[200px]"
              />
            </>
          }
        />

        {isError ? (
          <Card className="border-destructive/40">
            <CardContent className="py-6 text-sm text-destructive">
              {(error as any)?.message || "Failed to load activity logs."}
            </CardContent>
          </Card>
        ) : isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3">Time</th>
                    <th className="p-3">Employee / Actor</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Platform</th>
                    <th className="p-3">Source</th>
                    <th className="p-3">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground">
                        No activity records found.
                      </td>
                    </tr>
                  ) : (
                    activities.map((a: any) => (
                      <tr key={a._id} className="border-b last:border-0">
                        <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(a.timestamp)}
                        </td>
                        <td className="p-3 font-medium text-xs">{a.employeeName || "Unknown / External"}</td>
                        <td className="p-3">
                          <Badge variant="outline" className="text-[11px]">
                            {a.actionType}
                          </Badge>
                        </td>
                        <td className="p-3">
                          {["facebook", "instagram", "linkedin", "youtube"].includes(a.platform) ? (
                            <PlatformBadge platform={a.platform} />
                          ) : (
                            <Badge variant="secondary">{a.platform}</Badge>
                          )}
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">{a.source}</td>
                        <td className="p-3 text-xs">{a.description}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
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
