import { useState, type ElementType } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle2, Clock, History, Loader2, RefreshCw, XCircle } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";
import {
  ConnectionStatusBadge,
  PLATFORM_META,
  PlatformBadge,
  PlatformLogo,
  PlatformSelect,
  SOCIAL_PLATFORMS,
  SocialAccountAvatar,
  SocialEmptyActions,
  SocialEmptyState,
  SocialErrorState,
  SocialPageHeader,
  SocialPagination,
  formatDateTime,
} from "@/components/social/SocialShared";
import { tr } from "@/lib/i18nText";

const STATUS_STYLE: Record<string, { className: string; Icon: ElementType }> = {
  success: { className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300", Icon: CheckCircle2 },
  failed: { className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300", Icon: XCircle },
  running: { className: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300", Icon: Loader2 },
};

export default function SocialSyncManagement() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  // Syncing needs Social Media "Edit" on the server; View-only staff only see the health/logs.
  const { can } = usePermissions();
  const canSync = can("Social Media", "Edit");
  // Overview "Failed Syncs" card links here with ?status=failed.
  const [params] = useSearchParams();
  const [platform, setPlatform] = useState(params.get("platform") || "all");
  const [syncType, setSyncType] = useState("full");
  const [statusFilter, setStatusFilter] = useState(params.get("status") || "all");
  const [page, setPage] = useState(1);
  // After a long sync was handed to the background, refresh the list for a few minutes.
  const [watchUntil, setWatchUntil] = useState(0);

  const statusQuery = useQuery({
    queryKey: ["social-sync-status", platform, statusFilter, page],
    queryFn: () => socialService.getSyncStatus({ platform, status: statusFilter, page, limit: 20 }),
    refetchInterval: () => (Date.now() < watchUntil ? 15000 : false),
  });

  const syncMutation = useMutation({
    mutationFn: (payload: { accountId?: string; platform?: string; syncType?: string }) =>
      socialService.triggerManualSync(payload),
    onSuccess: (data: any) => {
      if (data?.started) {
        // Still running on the server (e.g. first sync reading the whole history).
        toast({ title: tr("Sync started"), description: tr("It keeps running in the background; this list updates by itself.") });
        setWatchUntil(Date.now() + 10 * 60 * 1000);
      } else {
        toast({ title: tr("Synchronization completed") });
      }
      queryClient.invalidateQueries({ queryKey: ["social-sync-status"] });
      queryClient.invalidateQueries({ queryKey: ["social-overview"] });
    },
    onError: (err: any) => toast({ title: tr("Sync failed"), description: err.message, variant: "destructive" }),
  });

  const allAccounts = statusQuery.data?.accounts || [];
  // Platform tabs: the account list, logs and "Run Manual Sync" follow the chosen platform.
  const accounts = platform === "all" ? allAccounts : allAccounts.filter((a: any) => a.platform === platform);
  const countOf = (p: string) => (p === "all" ? allAccounts.length : allAccounts.filter((a: any) => a.platform === p).length);
  const platformName = platform === "all" ? "" : PLATFORM_META[platform as keyof typeof PLATFORM_META]?.label || platform;
  const logs = statusQuery.data?.logs || [];
  const pagination = statusQuery.data?.pagination || { page: 1, totalPages: 1, total: 0 };
  const syncingAccountId = syncMutation.isPending ? syncMutation.variables?.accountId : undefined;

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <SocialPageHeader
          icon={RefreshCw}
          title="Sync Management"
          description="Hourly posts/comments polling, 6-hour analytics sync, Meta webhooks, and manual sync controls."
          actions={
            canSync && (
            <>
              <Select value={syncType} onValueChange={setSyncType}>
                <SelectTrigger className="w-[150px]" aria-label={tr("Sync type")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">{tr("Full Sync")}</SelectItem>
                  <SelectItem value="posts">{tr("Posts Only")}</SelectItem>
                  <SelectItem value="comments">{tr("Comments Only")}</SelectItem>
                  <SelectItem value="analytics">{tr("Analytics Only")}</SelectItem>
                </SelectContent>
              </Select>
              <Button
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate({ platform, syncType })}
              >
                {syncMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-1" />
                )}
                {platformName ? `${tr("Sync")} ${platformName}` : tr("Run Manual Sync")}
              </Button>
            </>
            )
          }
        />

        {statusQuery.isError && (
          <SocialErrorState
            message={(statusQuery.error as any)?.message || "Failed to load sync status."}
            onRetry={() => statusQuery.refetch()}
            retrying={statusQuery.isFetching}
          />
        )}

        <div className="flex flex-wrap gap-2" role="tablist" aria-label={tr("Platform")}>
          {(["all", ...SOCIAL_PLATFORMS] as string[]).map((p) => {
            const on = platform === p;
            return (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => { setPlatform(p); setPage(1); }}
                className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}
              >
                {p !== "all" && <PlatformLogo platform={p as any} size={16} decorative />}
                {p === "all" ? tr("All platforms") : PLATFORM_META[p as keyof typeof PLATFORM_META]?.label}
                <span className={`rounded-full px-1.5 text-xs ${on ? "bg-white/20" : "bg-muted text-muted-foreground"}`}>{countOf(p)}</span>
              </button>
            );
          })}
        </div>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">{tr("Per-Account Sync Health")}</CardTitle>
            <CardDescription>{tr("Trigger targeted manual syncs for individual connected accounts")}</CardDescription>
          </CardHeader>
          <CardContent>
            {statusQuery.isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-1/4" />
                    </div>
                    <Skeleton className="h-8 w-24" />
                  </div>
                ))}
              </div>
            ) : accounts.length === 0 && allAccounts.length > 0 ? (
              <SocialEmptyState compact title={`${tr("No connected")} ${platformName} ${tr("accounts.")}`} description="Connect one in Connected Accounts to sync it here." />
            ) : accounts.length === 0 ? (
              <SocialEmptyState
                compact
                showLogos
                title="No active accounts to sync."
                description="Connect a social account first; it will then be polled automatically every hour."
                action={<SocialEmptyActions showSync={false} />}
              />
            ) : (
              <div className="space-y-2.5">
                {accounts.map((acc: any) => (
                  <div
                    key={acc._id}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border p-3 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <SocialAccountAvatar platform={acc.platform} src={acc.profileImage} name={acc.accountName} size={40} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-sm break-all">{acc.accountName}</span>
                          <PlatformBadge platform={acc.platform} />
                          <ConnectionStatusBadge status={acc.connectionStatus} />
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {tr("Last synced:")} {formatDateTime(acc.lastSyncedAt)}
                        </p>
                      </div>
                    </div>
                    {canSync && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="self-start sm:self-auto shrink-0"
                      disabled={syncMutation.isPending || acc.connectionStatus !== "connected"}
                      onClick={() => syncMutation.mutate({ accountId: acc._id, syncType })}
                    >
                      {syncingAccountId === acc._id ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5 mr-1" />
                      )}
                      {tr("Sync Now")}
                    </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between space-y-0">
            <div>
              <CardTitle className="text-base">{tr("Synchronization Logs")}</CardTitle>
              <CardDescription>{tr("Execution history, fetched/upserted counts, rate-limits, and error details")}</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <PlatformSelect
                value={platform}
                onChange={(v) => {
                  setPlatform(v);
                  setPage(1);
                }}
                facebookLabel="Facebook"
                className="w-full sm:w-[170px]"
              />
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-[140px]" aria-label={tr("Status")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr("All Status")}</SelectItem>
                  <SelectItem value="success">{tr("Success")}</SelectItem>
                  <SelectItem value="failed">{tr("Failed")}</SelectItem>
                  <SelectItem value="running">{tr("Running")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {statusQuery.isLoading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : logs.length === 0 ? (
              <SocialEmptyState compact icon={History} title="No sync logs yet." description="Logs appear after the first scheduled or manual sync." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-sm">
                  <thead className="bg-muted/40">
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-3 font-medium">{tr("Started")}</th>
                      <th className="p-3 font-medium">{tr("Account")}</th>
                      <th className="p-3 font-medium">{tr("Platform")}</th>
                      <th className="p-3 font-medium">{tr("Type")}</th>
                      <th className="p-3 font-medium">{tr("Trigger")}</th>
                      <th className="p-3 font-medium">{tr("Status")}</th>
                      <th className="p-3 font-medium">{tr("Records")}</th>
                      <th className="p-3 font-medium">{tr("Error")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log: any) => {
                      const st = STATUS_STYLE[log.status];
                      const StIcon = st?.Icon;
                      return (
                        <tr key={log._id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(log.startedAt)}</td>
                          <td className="p-3 text-xs font-medium">{log.accountName || log.externalAccountId}</td>
                          <td className="p-3"><PlatformBadge platform={log.platform} /></td>
                          <td className="p-3 text-xs capitalize">{log.syncType}</td>
                          <td className="p-3 text-xs text-muted-foreground capitalize">{log.trigger}</td>
                          <td className="p-3">
                            <Badge variant="outline" className={`text-[11px] capitalize gap-1 ${st?.className || ""}`}>
                              {StIcon && <StIcon className={`h-3 w-3 ${log.status === "running" ? "animate-spin" : ""}`} />}
                              {log.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-xs whitespace-nowrap tabular-nums">
                            {Number(log.recordsFetched || 0).toLocaleString()} {tr("fetched /")} {Number(log.recordsUpserted || 0).toLocaleString()} saved
                          </td>
                          <td className="p-3 text-xs text-destructive max-w-[260px] truncate" title={log.errorMessage}>
                            {log.errorMessage || (log.rateLimited ? "Rate limited" : <span className="text-muted-foreground">—</span>)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {!statusQuery.isError && (logs.length > 0 || page > 1) && (
          <SocialPagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            noun="logs"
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
