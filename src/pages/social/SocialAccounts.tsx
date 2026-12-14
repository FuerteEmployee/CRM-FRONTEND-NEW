import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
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

const CONNECT_CARDS: { platform: SocialPlatform; title: string; subtitle: string }[] = [
  { platform: "facebook", title: "Facebook Pages", subtitle: "Read-only page posts, comments & page insights" },
  { platform: "instagram", title: "Instagram Professional", subtitle: "Business/Creator media, comments & insights" },
  { platform: "linkedin", title: "LinkedIn Organization", subtitle: "Organization posts, comments & share stats" },
  { platform: "youtube", title: "YouTube Channel", subtitle: "Channel videos, comments & YouTube Analytics" },
];

export default function SocialAccounts() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const connected = searchParams.get("connected");
    const err = searchParams.get("error");
    if (connected) {
      toast({ title: `${connected} connected`, description: "Initial monitoring sync has started." });
      setSearchParams({}, { replace: true });
      queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
    } else if (err) {
      toast({ title: "OAuth connection failed", description: err, variant: "destructive" });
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
      toast({ title: "Cannot start OAuth", description: err.message, variant: "destructive" });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => socialService.disconnectAccount(id),
    onSuccess: () => {
      toast({ title: "Account disconnected" });
      queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["social-accounts-status"] });
    },
    onError: (err: any) => toast({ title: "Disconnect failed", description: err.message, variant: "destructive" }),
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
        Connect {meta.label}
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
              <ShieldCheck className="h-3.5 w-3.5" /> Read-only access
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
                          <span className="break-all">Missing server env: {(cfg?.missingConfig || []).join(", ")}</span>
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
            <CardTitle className="text-base">Authorized Accounts</CardTitle>
            <CardDescription>Handle expired or revoked tokens by reconnecting via OAuth 2.0</CardDescription>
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
                            <ConnectionStatusBadge status={acc.connectionStatus} />
                          </div>
                          <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1">
                            <span className="break-all">Account ID: {acc.accountId}</span>
                            <span>Last sync: {formatDateTime(acc.lastSyncedAt)}</span>
                            {acc.tokenHint && <span className="font-mono">Token: {acc.tokenHint}</span>}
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
                            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Reconnect
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-emerald-700 border-emerald-200 gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Active
                          </Badge>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          disabled={disconnectMutation.isPending}
                          onClick={() => disconnectMutation.mutate(acc._id)}
                        >
                          <Trash2 className="h-4 w-4 mr-1" /> Disconnect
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
    </DashboardLayout>
  );
}
