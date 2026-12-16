import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePermissions } from "@/hooks/usePermissions";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, CheckCircle2, Link2, Loader2, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { socialService } from "@/api/services/social.service";
import { useToast } from "@/hooks/use-toast";
import {
  ConnectionStatusBadge,
  PLATFORM_META,
  PlatformBadge,
  PlatformLogo,
  SocialAccountAvatar,
  SocialEmptyState,
  SocialErrorState,
  SocialPageHeader,
  SocialPlatform,
  formatDateTime,
} from "@/components/social/SocialShared";
import { tr } from "@/lib/i18nText";

const CONNECT_CARDS: { platform: SocialPlatform; title: string; subtitle: string }[] = [
  { platform: "facebook", title: "Facebook Pages", subtitle: "Read-only page posts, comments & page insights" },
  { platform: "instagram", title: "Instagram Professional", subtitle: "Business/Creator media, comments & insights" },
  { platform: "linkedin", title: "LinkedIn Organization", subtitle: "Organization posts, comments & share stats" },
  { platform: "youtube", title: "YouTube Channel", subtitle: "Channel videos, comments & YouTube Analytics" },
];

const STATUS_HELP: Record<string, string> = {
  connected: "Token is valid. Posts and comments sync every hour, analytics every 6 hours.",
  expired: "The access token expired. Click Reconnect and log in again.",
  revoked: "Access was removed on the platform (password change or app removed). Click Reconnect.",
  error: "The last sync failed. See the message below; the next sync retries automatically.",
  disconnected: "Monitoring is stopped for this account.",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3 py-2 border-b last:border-b-0 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

// Opened by clicking an account's status badge: everything that explains the
// live status in one place, plus Sync now / jump to its posts.
function AccountStatusDialog({ account, onClose }: { account: any | null; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const canSync = can("Social Media", "Edit");
  const syncMutation = useMutation({
    mutationFn: () => socialService.triggerManualSync({ accountId: account?._id, syncType: "full" }),
    onSuccess: () => {
      toast({ title: tr("Synchronization completed") });
      queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
    },
    onError: (err: any) => toast({ title: tr("Sync failed"), description: err.message, variant: "destructive" }),
  });
  if (!account) return null;
  const webhook = account.metadata?.webhook;
  const perms: string[] = Array.isArray(account.permissions) ? account.permissions : [];
  return (
    <Dialog open={!!account} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SocialAccountAvatar platform={account.platform} src={account.profileImage} name={account.accountName} size={32} />
            <span className="break-all">{account.accountName}</span>
          </DialogTitle>
          <DialogDescription>{tr("Live status of this connected account.")}</DialogDescription>
        </DialogHeader>
        <div>
          <Row label="Status">
            <ConnectionStatusBadge status={account.connectionStatus} />
            <p className="text-xs text-muted-foreground mt-1">{STATUS_HELP[account.connectionStatus] || ""}</p>
            {account.statusMessage && <p className="text-xs text-destructive mt-1">{account.statusMessage}</p>}
          </Row>
          <Row label="Last sync">
            {formatDateTime(account.lastSyncedAt)}
            {account.lastSyncStatus && <span className="ml-2 text-xs text-muted-foreground">({account.lastSyncStatus})</span>}
          </Row>
          <Row label="Token">
            {account.tokenExpiresAt ? `Expires ${formatDateTime(account.tokenExpiresAt)}` : "Does not expire (unless access is removed)"}
          </Row>
          {account.platform === "facebook" && (
            <Row label="Live updates">
              {!webhook ? (
                <span className="text-muted-foreground">{tr("Not checked yet (reconnect to set up)")}</span>
              ) : webhook.subscribed ? (
                <span className="text-emerald-700">{tr("On: new posts and comments arrive live")}</span>
              ) : (
                <span className="text-destructive">{tr("Off:")} {webhook.error || "subscription failed"}{tr(". Hourly sync still runs.")}</span>
              )}
            </Row>
          )}
          <Row label="Account ID"><span className="font-mono text-xs">{account.accountId}</span></Row>
          {perms.length > 0 && (
            <Row label="Permissions">
              <div className="flex flex-wrap gap-1">
                {perms.map((p) => (
                  <Badge key={p} variant="secondary" className="font-mono text-[10px]">{p}</Badge>
                ))}
              </div>
            </Row>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => navigate("/admin/social/posts")}>{tr("View posts")}</Button>
          <Button variant="outline" size="sm" onClick={() => navigate("/admin/social/sync")}>{tr("Sync history")}</Button>
          {canSync && account.connectionStatus === "connected" && (
            <Button size="sm" disabled={syncMutation.isPending} onClick={() => syncMutation.mutate()}>
              {syncMutation.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
              {tr("Sync now")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function SocialAccounts() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusAccount, setStatusAccount] = useState<any | null>(null);

  useEffect(() => {
    const connected = searchParams.get("connected");
    const err = searchParams.get("error");
    if (connected) {
      toast({ title: `${connected} connected`, description: tr("Initial monitoring sync has started.") });
      setSearchParams({}, { replace: true });
      queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
    } else if (err) {
      toast({ title: tr("OAuth connection failed"), description: err, variant: "destructive" });
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, toast, queryClient]);

  const accountsQuery = useQuery({
    queryKey: ["social-accounts"],
    queryFn: () => socialService.getAccounts(),
  });
  const statusQuery = useQuery({
    queryKey: ["social-accounts-status"],
    queryFn: () => socialService.getAccountsStatus(),
  });

  const connectMutation = useMutation({
    mutationFn: (platform: SocialPlatform) => socialService.startConnect(platform),
    onSuccess: (res: any) => {
      if (res?.authUrl) {
        window.location.href = res.authUrl;
      }
    },
    onError: (err: any) => {
      toast({ title: tr("Cannot start OAuth"), description: err.message, variant: "destructive" });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => socialService.disconnectAccount(id),
    onSuccess: () => {
      toast({ title: tr("Account disconnected") });
      queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["social-accounts-status"] });
    },
    onError: (err: any) => toast({ title: tr("Disconnect failed"), description: err.message, variant: "destructive" }),
  });

  const platformConfigMap = new Map<string, any>(
    (statusQuery.data?.platforms || []).map((p: any) => [p.platform, p])
  );
  const accounts = accountsQuery.data?.accounts || [];

  const isConfigured = (platform: SocialPlatform) => {
    const cfg = platformConfigMap.get(platform);
    return cfg ? cfg.configured : true;
  };
  const connectingPlatform = connectMutation.isPending ? connectMutation.variables : undefined;

  const connectButton = (platform: SocialPlatform, opts: { full?: boolean; variant?: "default" | "outline" } = {}) => {
    const meta = PLATFORM_META[platform];
    const busy = connectingPlatform === platform;
    return (
      <Button
        key={platform}
        size="sm"
        variant={opts.variant || "outline"}
        className={`${opts.full ? "w-full" : ""} gap-2`}
        disabled={connectMutation.isPending || !isConfigured(platform)}
        onClick={() => connectMutation.mutate(platform)}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlatformLogo platform={platform} size={16} decorative />}
        {tr("Connect")} {meta.label}
      </Button>
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <SocialPageHeader
          icon={Link2}
          title="Connected Social Accounts"
          description="Connect read-only OAuth 2.0 accounts for monitoring. Access tokens are encrypted at rest and never exposed."
          actions={
            <div className="inline-flex items-center gap-1.5 rounded-full border bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> {tr("Read-only access")}
            </div>
          }
        />

        {statusQuery.isError && (
          <SocialErrorState
            message={(statusQuery.error as any)?.message || "Could not check which platforms are configured on the server."}
            onRetry={() => statusQuery.refetch()}
            retrying={statusQuery.isFetching}
          />
        )}

        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          {CONNECT_CARDS.map((card) => {
            const meta = PLATFORM_META[card.platform];
            const cfg = platformConfigMap.get(card.platform);
            const configured = isConfigured(card.platform);
            const count = accounts.filter((a: any) => a.platform === card.platform).length;

            return (
              <Card
                key={card.platform}
                className="flex flex-col shadow-sm border-t-4"
                style={{ borderTopColor: meta.brandColor }}
                data-testid={`connect-card-${card.platform}`}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <PlatformLogo platform={card.platform} size={36} />
                    {count > 0 && (
                      <Badge variant="secondary" className="text-[11px]">
                        {count} linked
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-sm pt-2">{card.title}</CardTitle>
                  <CardDescription className="text-xs">{card.subtitle}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3">
                  {statusQuery.isLoading ? (
                    <Skeleton className="h-8 w-full" />
                  ) : (
                    <>
                      {!configured && (
                        <div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-2 text-[11px] text-amber-800 dark:text-amber-300 flex gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span className="break-all">{tr("Missing server env:")} {(cfg?.missingConfig || []).join(", ")}</span>
                        </div>
                      )}
                      {connectButton(card.platform, { full: true, variant: "default" })}
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">{tr("Authorized Accounts")}</CardTitle>
            <CardDescription>{tr("Handle expired or revoked tokens by reconnecting via OAuth 2.0")}</CardDescription>
          </CardHeader>
          <CardContent>
            {accountsQuery.isError ? (
              <SocialErrorState
                message={(accountsQuery.error as any)?.message || "Failed to load connected accounts."}
                onRetry={() => accountsQuery.refetch()}
                retrying={accountsQuery.isFetching}
              />
            ) : accountsQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-lg border p-4">
                    <Skeleton className="h-11 w-11 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : accounts.length === 0 ? (
              <SocialEmptyState
                showLogos
                title="No accounts connected yet"
                description="Connect a Facebook Page, Instagram Professional account, LinkedIn Organization or YouTube channel to start read-only monitoring."
                action={CONNECT_CARDS.map((c) => connectButton(c.platform))}
              />
            ) : (
              <div className="space-y-3">
                {accounts.map((acc: any) => {
                  const needsReconnect = acc.connectionStatus === "expired" || acc.connectionStatus === "revoked" || acc.connectionStatus === "error";
                  return (
                    <div
                      key={acc._id}
                      className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between rounded-lg border p-4 hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <SocialAccountAvatar platform={acc.platform} src={acc.profileImage} name={acc.accountName} size={48} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm break-all">{acc.accountName}</span>
                            <PlatformBadge platform={acc.platform} />
                            <button
                              type="button"
                              className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:opacity-80"
                              title={tr("View live status")}
                              aria-label={`View live status of ${acc.accountName}`}
                              onClick={() => setStatusAccount(acc)}
                            >
                              <ConnectionStatusBadge status={acc.connectionStatus} />
                            </button>
                          </div>
                          <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1">
                            <span className="break-all">{tr("Account ID:")} {acc.accountId}</span>
                            <span>{tr("Last sync:")} {formatDateTime(acc.lastSyncedAt)}</span>
                            {acc.tokenHint && <span className="font-mono">{tr("Token:")} {acc.tokenHint}</span>}
                          </div>
                          {acc.statusMessage && (
                            <p className="text-xs text-destructive mt-1">{acc.statusMessage}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {needsReconnect ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => connectMutation.mutate(acc.platform)}
                          >
                            <RefreshCw className="h-3.5 w-3.5 mr-1" /> {tr("Reconnect")}
                          </Button>
                        ) : (
                          <button
                            type="button"
                            className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:opacity-80"
                            title={tr("View live status")}
                            onClick={() => setStatusAccount(acc)}
                          >
                            <Badge variant="outline" className="text-emerald-700 border-emerald-200 gap-1 cursor-pointer">
                              <CheckCircle2 className="h-3 w-3" /> {tr("Active")}
                            </Badge>
                          </button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          disabled={disconnectMutation.isPending}
                          onClick={() => disconnectMutation.mutate(acc._id)}
                        >
                          <Trash2 className="h-4 w-4 mr-1" /> {tr("Disconnect")}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <AccountStatusDialog account={statusAccount} onClose={() => setStatusAccount(null)} />
    </DashboardLayout>
  );
}
