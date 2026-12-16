import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Loader2 } from "lucide-react";

import { whatsappService } from "@/api/services/whatsapp.service";
import { useToast } from "@/hooks/use-toast";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { tr } from "@/lib/i18nText";

interface Connection {
  _id: string;
  phone_number_id: string;
  waba_id: string;
  display_phone_number?: string;
  access_token_masked: string;
  app_secret_configured: boolean;
  app_id?: string;
  webhook_registered?: boolean;
  webhook_registration_error?: string;
  is_live: boolean;
  last_synced?: string;
}

export function ConnectAccountPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ phone_number_id: "", waba_id: "", access_token: "", app_secret: "", app_id: "" });
  const [tokenDialogFor, setTokenDialogFor] = useState<Connection | null>(null);
  const [tokenForm, setTokenForm] = useState({ access_token: "", app_secret: "", app_id: "" });

  const { data, isLoading } = useQuery({
    queryKey: ["whatsapp-integrations"],
    queryFn: () => whatsappService.getIntegrations(),
  });
  const connections: Connection[] = data?.connections || [];

  const connectMutation = useMutation({
    mutationFn: () => whatsappService.connect(form),
    onSuccess: (result: Connection) => {
      if (result.app_id) {
        if (result.webhook_registered) {
          toast({ title: tr("WhatsApp number connected"), description: tr("Webhook registered automatically.") });
        } else {
          toast({
            title: tr("Number connected, but webhook registration failed"),
            description: result.webhook_registration_error || "Register it manually in Meta's dashboard instead.",
            variant: "destructive",
          });
        }
      } else {
        toast({ title: tr("WhatsApp number connected") });
      }
      setOpen(false);
      setForm({ phone_number_id: "", waba_id: "", access_token: "", app_secret: "", app_id: "" });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-integrations"] });
    },
    onError: (err: any) => toast({ title: tr("Connection failed"), description: err.message, variant: "destructive" }),
  });

  const updateTokenMutation = useMutation({
    mutationFn: () =>
      whatsappService.updateToken(tokenDialogFor!._id, {
        ...(tokenForm.access_token ? { access_token: tokenForm.access_token } : {}),
        ...(tokenForm.app_secret ? { app_secret: tokenForm.app_secret } : {}),
        ...(tokenForm.app_id ? { app_id: tokenForm.app_id } : {}),
      }),
    onSuccess: (result: Connection) => {
      if (result.app_id && result.app_secret_configured) {
        toast(
          result.webhook_registered
            ? { title: "Credentials updated", description: "Webhook registered automatically." }
            : { title: "Credentials updated, but webhook registration failed", description: result.webhook_registration_error, variant: "destructive" }
        );
      } else {
        toast({ title: tr("Credentials updated") });
      }
      setTokenDialogFor(null);
      setTokenForm({ access_token: "", app_secret: "", app_id: "" });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-integrations"] });
    },
    onError: (err: any) => toast({ title: tr("Update failed"), description: err.message, variant: "destructive" }),
  });

  const recheckMutation = useMutation({
    mutationFn: (id: string) => whatsappService.recheckWebhook(id),
    onSuccess: (result: Connection) => {
      toast(
        result.webhook_registered
          ? { title: "Webhook registered", description: "Meta is now connected to this CRM." }
          : { title: "Webhook registration still failing", description: result.webhook_registration_error, variant: "destructive" }
      );
      queryClient.invalidateQueries({ queryKey: ["whatsapp-integrations"] });
    },
    onError: (err: any) => toast({ title: tr("Recheck failed"), description: err.message, variant: "destructive" }),
  });

  const liveModeMutation = useMutation({
    mutationFn: ({ id, isLive }: { id: string; isLive: boolean }) => whatsappService.setLiveMode(id, isLive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["whatsapp-integrations"] });
    },
    onError: (err: any) => toast({ title: tr("Failed to update"), description: err.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => whatsappService.disconnect(id),
    onSuccess: () => {
      toast({ title: tr("Number disconnected") });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-integrations"] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {tr("Connect a WhatsApp Business Cloud API number to send and receive messages for this account.")}
        </p>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setForm({ phone_number_id: "", waba_id: "", access_token: "", app_secret: "", app_id: "" });
          }}
        >
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4 mr-1" /> {tr("Connect Number")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{tr("Connect WhatsApp Number")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{tr("Phone Number ID")}</Label>
                <Input
                  value={form.phone_number_id}
                  onChange={(e) => setForm({ ...form, phone_number_id: e.target.value })}
                  placeholder={tr("From Meta Business Manager")}
                />
              </div>
              <div>
                <Label>{tr("WhatsApp Business Account ID (WABA)")}</Label>
                <Input value={form.waba_id} onChange={(e) => setForm({ ...form, waba_id: e.target.value })} />
              </div>
              <div>
                <Label>{tr("Access Token")}</Label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={form.access_token}
                  onChange={(e) => setForm({ ...form, access_token: e.target.value })}
                  placeholder={tr("Permanent system-user token")}
                />
              </div>
              <div>
                <Label>{tr("App ID (optional)")}</Label>
                <Input
                  value={form.app_id}
                  onChange={(e) => setForm({ ...form, app_id: e.target.value })}
                  placeholder={tr("Enables automatic webhook registration")}
                />
              </div>
              <div>
                <Label>{tr("App Secret")} {form.app_id ? "" : "(optional)"}</Label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={form.app_secret}
                  onChange={(e) => setForm({ ...form, app_secret: e.target.value })}
                  placeholder={tr("Enables webhook signature verification + auto-registration")}
                />
              </div>
              {form.app_id && form.app_secret && (
                <p className="text-xs text-muted-foreground">
                  {tr("With both filled in, the webhook will be registered with Meta automatically — no need to set it up by hand in Meta's dashboard.")}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button
                onClick={() => connectMutation.mutate()}
                disabled={connectMutation.isPending || !form.phone_number_id || !form.waba_id || !form.access_token}
              >
                {connectMutation.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                {tr("Connect")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">{tr("Loading…")}</p>
      ) : connections.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {tr("No WhatsApp number connected yet.")}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {connections.map((c) => (
            <Card key={c._id}>
              <CardContent className="py-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium">{c.display_phone_number || c.phone_number_id}</div>
                  <div className="text-xs text-muted-foreground">
                    {tr("Token")} {c.access_token_masked} {tr("· WABA")} {c.waba_id}
                    {c.app_secret_configured && " · App Secret set"}
                  </div>
                  {c.app_id && (
                    <div className="text-xs mt-0.5">
                      {c.webhook_registered ? (
                        <span className="text-green-600">{tr("Webhook registered automatically")}</span>
                      ) : (
                        <span className="text-destructive" title={c.webhook_registration_error}>
                          {tr("Auto webhook registration failed — set it up manually in Meta's dashboard")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <Badge variant={c.is_live ? "default" : "secondary"}>
                    {c.is_live ? "Live" : "Safe mode"}
                  </Badge>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{tr("Live sends")}</span>
                    <Switch
                      checked={c.is_live}
                      onCheckedChange={(checked) => liveModeMutation.mutate({ id: c._id, isLive: checked })}
                    />
                  </div>
                  {c.app_id && !c.webhook_registered && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={recheckMutation.isPending}
                      onClick={() => recheckMutation.mutate(c._id)}
                    >
                      {recheckMutation.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                      {tr("Recheck Webhook")}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTokenForm({ access_token: "", app_secret: "", app_id: "" });
                      setTokenDialogFor(c);
                    }}
                  >
                    {tr("Update Token")}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => disconnectMutation.mutate(c._id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!tokenDialogFor} onOpenChange={(o) => !o && setTokenDialogFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tr("Update Credentials —")} {tokenDialogFor?.display_phone_number || tokenDialogFor?.phone_number_id}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {tr("Fill in only what you want to change — leave a field blank to keep its current value.")}
            </p>
            <div>
              <Label>{tr("New Access Token")}</Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={tokenForm.access_token}
                onChange={(e) => setTokenForm({ ...tokenForm, access_token: e.target.value })}
                placeholder={tr("e.g. replacing a temporary token with a permanent one")}
              />
            </div>
            <div>
              <Label>{tr("New App Secret")}</Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={tokenForm.app_secret}
                onChange={(e) => setTokenForm({ ...tokenForm, app_secret: e.target.value })}
                placeholder={tr("Enables webhook signature verification")}
              />
            </div>
            <div>
              <Label>{tr("New App ID")}</Label>
              <Input
                value={tokenForm.app_id}
                onChange={(e) => setTokenForm({ ...tokenForm, app_id: e.target.value })}
                placeholder={tr("Add this (with App Secret) to enable auto webhook registration")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => updateTokenMutation.mutate()}
              disabled={updateTokenMutation.isPending || (!tokenForm.access_token && !tokenForm.app_secret && !tokenForm.app_id)}
            >
              {updateTokenMutation.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              {tr("Update")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
