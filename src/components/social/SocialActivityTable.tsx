import { useState, type ElementType } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Activity } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import {
  PlatformBadge,
  SocialEmptyState,
  SocialErrorState,
  SocialFiltersBar,
  SocialPageHeader,
  SocialPagination,
  formatDateTime,
  isSocialPlatform,
} from "@/components/social/SocialShared";
import { tr } from "@/lib/i18nText";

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
  { value: "post_created", label: "Post Created" },
  { value: "post_updated", label: "Post Edited" },
  { value: "post_deleted", label: "Post Deleted" },
  { value: "post_submitted", label: "Submitted for Approval" },
  { value: "post_approved", label: "Post Approved" },
  { value: "post_rejected", label: "Post Rejected" },
  { value: "post_scheduled", label: "Post Scheduled" },
  { value: "post_unscheduled", label: "Schedule Removed" },
  { value: "post_published", label: "Post Published" },
  { value: "post_publish_failed", label: "Publish Failed" },
  { value: "media_uploaded", label: "Media Uploaded" },
  { value: "comment_replied", label: "Comment Replied" },
  { value: "comment_assigned", label: "Comment Assigned" },
  { value: "comment_status_changed", label: "Comment Status" },
  { value: "comment_hidden", label: "Comment Hidden" },
  { value: "comment_unhidden", label: "Comment Unhidden" },
  { value: "comment_deleted", label: "Comment Deleted" },
  { value: "approval_setting_changed", label: "Approval Setting" },
];

const ACTION_LABELS: Record<string, string> = Object.fromEntries(ACTION_OPTIONS.map((o) => [o.value, o.label]));

const actionTone = (action: string) => {
  if (action === "api_error" || action === "token_expired" || action === "account_disconnected" || action === "post_publish_failed" || action === "comment_deleted" || action === "post_rejected")
    return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300";
  if (action === "post_published" || action === "post_approved" || action === "comment_replied")
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300";
  if (action.startsWith("post_") || action.startsWith("comment_"))
    return "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300";
  if (action.startsWith("account_")) return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300";
  if (action.endsWith("_detected") || action.endsWith("_synced") || action === "manual_sync")
    return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300";
  return "";
};

export function SocialActivityTable({
  title,
  subtitle,
  icon,
  onlyEmployees = false,
}: {
  title: string;
  subtitle: string;
  icon: ElementType;
  onlyEmployees?: boolean;
}) {
  const [platform, setPlatform] = useState("all");
  const [actionType, setActionType] = useState("all");
  const [employeeId, setEmployeeId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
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
      <div className="space-y-6 animate-fade-in pb-10">
        <SocialPageHeader icon={icon} title={title} description={subtitle} />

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
                <SelectTrigger className="w-full sm:w-[190px]" aria-label={tr("Action")}>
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
                placeholder={tr("Filter by Employee ID...")}
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-[200px]"
              />
            </>
          }
        />

        {isError ? (
          <SocialErrorState
            message={(error as any)?.message || "Failed to load activity logs."}
            onRetry={() => refetch()}
            retrying={isFetching}
          />
        ) : isLoading ? (
          <Card>
            <CardContent className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </CardContent>
          </Card>
        ) : activities.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="p-0">
              <SocialEmptyState
                icon={Activity}
                title="No activity records found."
                description={
                  onlyEmployees
                    ? "Staff actions such as connecting accounts, viewing posts or running syncs will be listed here."
                    : "Connections, detected posts/comments, syncs and errors will be listed here."
                }
              />
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-sm">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="bg-muted/40">
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">{tr("Time")}</th>
                    <th className="p-3 font-medium">{tr("Employee / Actor")}</th>
                    <th className="p-3 font-medium">{tr("Action")}</th>
                    <th className="p-3 font-medium">{tr("Platform")}</th>
                    <th className="p-3 font-medium">{tr("Source")}</th>
                    <th className="p-3 font-medium">{tr("Result")}</th>
                    <th className="p-3 font-medium">{tr("Description")}</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((a: any) => (
                    <tr key={a._id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(a.timestamp)}
                      </td>
                      <td className="p-3 font-medium text-xs">{a.employeeName || "Unknown / External"}</td>
                      <td className="p-3">
                        <Badge variant="outline" className={`text-[11px] whitespace-nowrap ${actionTone(a.actionType || "")}`} title={a.actionType}>
                          {ACTION_LABELS[a.actionType] || a.actionType}
                        </Badge>
                      </td>
                      <td className="p-3">
                        {isSocialPlatform(a.platform) ? (
                          <PlatformBadge platform={a.platform} />
                        ) : (
                          <Badge variant="secondary" className="capitalize">{a.platform}</Badge>
                        )}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">{a.source}</td>
                      <td className="p-3">
                        {a.result === "failed" ? (
                          <Badge variant="outline" className="border-red-200 bg-red-50 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-300" title={a.errorMessage || ""}>
                            {tr("Failed")}
                          </Badge>
                        ) : (
                          <span className="text-[11px] text-emerald-600">{tr("Success")}</span>
                        )}
                      </td>
                      <td className="p-3 text-xs">{a.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}

        {!isError && (activities.length > 0 || page > 1) && (
          <SocialPagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            noun="entries"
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
