import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, RefreshCw } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import { useToast } from "@/hooks/use-toast";
import { ConnectionStatusBadge, PlatformBadge, formatDateTime } from "@/components/social/SocialShared";

export default function SocialSyncManagement() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [platform, setPlatform] = useState("all");
  const [syncType, setSyncType] = useState("full");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const statusQuery = useQuery({
    queryKey: ["social-sync-status", platform, statusFilter, page],
    queryFn: () => socialService.getSyncStatus({ platform, status: statusFilter, page, limit: 20 }),
  });

  const syncMutation = useMutation({
    mutationFn: (payload: { accountId?: string; platform?: string; syncType?: string }) =>
      socialService.triggerManualSync(payload),
    onSuccess: () => {
      toast({ title: "Synchronization completed" });
      queryClient.invalidateQueries({ queryKey: ["social-sync-status"] });
      queryClient.invalidateQueries({ queryKey: ["social-overview"] });
    },
    onError: (err: any) => toast({ title: "Sync failed", description: err.message, variant: "destructive" }),
  });

  const accounts = statusQuery.data?.accounts || [];
  const logs = statusQuery.data?.logs || [];
  const pagination = statusQuery.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <RefreshCw className="h-6 w-6 text-primary" /> Sync Management
            </h1>
            <p className="text-sm text-muted-foreground">
              Hourly posts/comments polling, 6-hour analytics sync, Meta webhooks, and manual sync controls.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={syncType} onValueChange={setSyncType}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="full">Full Sync</SelectItem>
                <SelectItem value="posts">Posts Only</SelectItem>
                <SelectItem value="comments">Comments Only</SelectItem>
                <SelectItem value="analytics">Analytics Only</SelectItem>
              </SelectContent>
            </Select>
            <Button
              disabled={syncMutation.isPending}
              onClick={() => syncMutation.mutate({ platform, syncType })}
            >
              {syncMutation.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Run Manual Sync
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Per-Account Sync Health</CardTitle>
            <CardDescription>Trigger targeted manual syncs for individual connected accounts</CardDescription>
          </CardHeader>
          <CardContent>
            {statusQuery.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : accounts.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No active accounts to sync.</p>
            ) : (
              <div className="space-y-2.5">
                {accounts.map((acc: any) => (
                  <div key={acc._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="flex items-center gap-2">
                      <PlatformBadge platform={acc.platform} />
                      <span className="font-medium text-sm">{acc.accountName}</span>
                      <ConnectionStatusBadge status={acc.connectionStatus} />
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span>Last synced: {formatDateTime(acc.lastSyncedAt)}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={syncMutation.isPending || acc.connectionStatus !== "connected"}
                        onClick={() => syncMutation.mutate({ accountId: acc._id, syncType })}
                      >
                        Sync Now
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Synchronization Logs</CardTitle>
              <CardDescription>Execution history, fetched/upserted counts, rate-limits, and error details</CardDescription>
            </div>
            <div className="flex gap-2">
              <Select
                value={platform}
                onValueChange={(v) => {
                  setPlatform(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Platforms</SelectItem>
                  <SelectItem value="facebook">Facebook</SelectItem>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="linkedin">LinkedIn</SelectItem>
                  <SelectItem value="youtube">YouTube</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[130px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="success">Success</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="p-3">Started</th>
                  <th className="p-3">Account</th>
                  <th className="p-3">Platform</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Trigger</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Records</th>
                  <th className="p-3">Error</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      No sync logs yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((log: any) => (
                    <tr key={log._id} className="border-b last:border-0">
                      <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(log.startedAt)}</td>
                      <td className="p-3 text-xs font-medium">{log.accountName || log.externalAccountId}</td>
                      <td className="p-3"><PlatformBadge platform={log.platform} /></td>
                      <td className="p-3 text-xs">{log.syncType}</td>
                      <td className="p-3 text-xs text-muted-foreground">{log.trigger}</td>
                      <td className="p-3">
                        <Badge variant={log.status === "failed" ? "destructive" : "outline"} className="text-[11px] capitalize">
                          {log.status}
                        </Badge>
                      </td>
                      <td className="p-3 text-xs">
                        {log.recordsFetched} fetched / {log.recordsUpserted} saved
                      </td>
                      <td className="p-3 text-xs text-destructive max-w-[260px] truncate" title={log.errorMessage}>
                        {log.errorMessage || (log.rateLimited ? "Rate limited" : "—")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} logs)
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
