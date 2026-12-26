import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plug, ShoppingBag } from "lucide-react";
import { integrationService } from "@/api/services/integration.service";
import { tr } from "@/lib/i18nText";
import { IntegrationConnectDialog } from "./IntegrationConnectDialog";
import { IntegrationDetail } from "./IntegrationDetail";
import { STATUS_CLASS, STATUS_LABEL, type Integration, type Provider } from "./integrationTypes";

// Add an icon here for a new provider; without one it shows a plug.
const LOGOS: Record<string, any> = { shopify: ShoppingBag };

// Setup > Settings > Integrations > Connected Apps. Everything about a
// provider (name, form fields, help) comes from the backend registry.
export function IntegrationsSettingsTab() {
  const queryClient = useQueryClient();
  const [connecting, setConnecting] = useState<{ provider: Provider; existing?: Integration } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const providers = useQuery<Provider[]>({ queryKey: ["integration-providers"], queryFn: integrationService.providers });
  const integrations = useQuery<Integration[]>({
    queryKey: ["integrations"],
    queryFn: integrationService.list,
    // While a sync runs, show its progress.
    refetchInterval: (q) => ((q.state.data as Integration[] | undefined)?.some((i) => i.syncing) ? 3000 : false),
  });

  const open = integrations.data?.find((i) => i._id === openId);
  const openProvider = providers.data?.find((p) => p.key === open?.provider);
  const isLoading = providers.isLoading || integrations.isLoading;
  const error = (providers.error || integrations.error) as Error | null;

  return (
    <div className="space-y-6">
      {open ? (
        <IntegrationDetail
          integration={open}
          provider={openProvider}
          onBack={() => setOpenId(null)}
          onReconnect={() => openProvider && setConnecting({ provider: openProvider, existing: open })}
        />
      ) : (
        <Card className="border shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <div className="flex items-center gap-2">
              <Plug className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">{tr("Connected Apps")}</CardTitle>
            </div>
            <p className="text-sm text-muted-foreground">
              {tr("Connect your own online store. Its orders then come into the CRM automatically, under Online Orders in the left menu.")}
            </p>
          </CardHeader>
          <CardContent className="p-6">
            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {tr("Loading…")}</div>
            ) : error ? (
              <div className="space-y-3">
                <p className="text-sm text-destructive">{error.message || tr("Couldn't load the integrations.")}</p>
                <Button size="sm" variant="outline" onClick={() => { providers.refetch(); integrations.refetch(); }}>{tr("Try again")}</Button>
              </div>
            ) : !providers.data?.length ? (
              <p className="text-sm text-muted-foreground">{tr("No integrations are switched on for your company yet.")}</p>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {providers.data.map((p) => {
                  const Logo = LOGOS[p.logo] || Plug;
                  const mine = (integrations.data || []).filter((i) => i.provider === p.key);
                  return (
                    <div key={p.key} className="border rounded-lg p-5 space-y-4" data-testid={`provider-${p.key}`}>
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"><Logo className="h-5 w-5 text-primary" /></div>
                        <div className="min-w-0">
                          <p className="font-semibold">{p.name}</p>
                          <p className="text-sm text-muted-foreground">{tr(p.description)}</p>
                        </div>
                      </div>
                      {mine.map((i) => (
                        <button key={i._id} type="button" onClick={() => setOpenId(i._id)} className="w-full flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-left hover:bg-muted/50">
                          <span className="min-w-0">
                            <span className="block text-sm font-medium truncate">{i.display_name}</span>
                            <span className="block text-xs text-muted-foreground truncate">{i.external_account_id}</span>
                          </span>
                          <Badge variant="outline" className={STATUS_CLASS[i.status]}>{tr(STATUS_LABEL[i.status])}</Badge>
                        </button>
                      ))}
                      {p.status === "available" ? (
                        <Button size="sm" variant={mine.length ? "outline" : "default"} onClick={() => setConnecting({ provider: p })}>
                          {mine.length ? tr("Connect another store") : tr("Connect")}
                        </Button>
                      ) : (
                        <Badge variant="outline">{tr("Coming soon")}</Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {connecting && (
        <IntegrationConnectDialog
          provider={connecting.provider}
          existing={connecting.existing}
          onClose={() => setConnecting(null)}
          onConnected={async (i) => {
            await queryClient.invalidateQueries({ queryKey: ["integrations"] });
            setConnecting(null);
            setOpenId(i._id);
          }}
        />
      )}
    </div>
  );
}
