import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Play, Square, Edit2, Trash2, MessageCircle } from "lucide-react";

import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { whatsappCampaignService } from "@/api/services/whatsappCampaign.service";
import { useToast } from "@/hooks/use-toast";
import { usePermissions } from "@/hooks/usePermissions";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

import { ConnectAccountPanel } from "@/components/whatsapp/ConnectAccountPanel";
import { TemplatesPanel } from "@/components/whatsapp/TemplatesPanel";
import { AutoMessagesPanel } from "@/components/whatsapp/AutoMessagesPanel";
import { useWhatsAppUnread } from "@/hooks/useWhatsAppUnread";
import { hasAutoMessages } from "@/lib/salesOrders";
import { CampaignForm } from "@/components/whatsapp/CampaignForm";
import { TemplateConditionsPanel } from "@/components/whatsapp/TemplateConditionsPanel";
import { WhatsAppChat } from "@/components/whatsapp/WhatsAppChat";
import { WhatsAppLogs } from "@/components/whatsapp/WhatsAppLogs";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";
import { ALL_DATES, inDateFilter, type DateFilterValue } from "@/lib/dateRange";

const AUDIENCE_LABELS: Record<string, string> = {
  leads: "Leads (filter)",
  selected_leads: "Picked leads",
  customers: "Customers",
  upload: "Uploaded sheet",
};

const STATUS_STYLES: Record<string, string> = {
  Draft: "bg-slate-50 text-slate-600 border-slate-200",
  Scheduled: "bg-blue-50 text-blue-600 border-blue-200",
  InProgress: "bg-amber-50 text-amber-600 border-amber-200",
  Completed: "bg-emerald-50 text-emerald-600 border-emerald-200",
  Failed: "bg-red-50 text-red-600 border-red-200",
  Cancelled: "bg-slate-50 text-slate-500 border-slate-200",
};

// Clicking a stat card opens Sent Messages filtered to that status.
function CampaignsTab({ onOpenLogs, startWith, onStarted, businessName }: { onOpenLogs: (status: string) => void; startWith: string; onStarted: () => void; businessName?: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);

  // "Send in a campaign" on the Templates tab opens a new campaign with that template.
  useEffect(() => {
    if (!startWith) return;
    setEditing({ template_id: startWith });
    setFormOpen(true);
    onStarted();
  }, [startWith, onStarted]);

  // Refresh every 4s while a campaign is sending, otherwise every 30s so
  // late delivered/read updates (from the webhook) still show up.
  const refreshEvery = (campaignsResponse: any) =>
    (campaignsResponse?.data || []).some((c: any) => c.status === "InProgress") ? 4000 : 30000;

  const { data: analyticsData } = useQuery({
    queryKey: ["whatsapp-analytics"],
    queryFn: () => whatsappCampaignService.getAnalytics(),
    refetchInterval: () => refreshEvery(queryClient.getQueryData(["whatsapp-campaigns"])),
  });
  const funnel = analyticsData?.data?.funnel;

  const { data: campaignsData } = useQuery({
    queryKey: ["whatsapp-campaigns"],
    queryFn: () => whatsappCampaignService.getCampaigns(),
    refetchInterval: (query) => refreshEvery(query.state.data),
  });
  const allCampaigns = campaignsData?.data || [];

  // "Filter" button: rules run in the browser on the loaded campaigns.
  const [ruleFilter, setRuleFilter] = useRuleFilter("whatsapp-marketing");
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(ALL_DATES); // by created date
  const campaignFilterFields: FilterField[] = useMemo(() => [
    { key: "name", label: tr("Campaign"), type: "text" },
    { key: "status", label: tr("Status"), type: "select", options: Object.keys(STATUS_STYLES).map((s) => ({ value: s, label: s })) },
    { key: "template_id", label: tr("Template"), type: "text", get: (c: any) => String(c.template_id || "").replace(/_/g, " ") },
    { key: "audience_source", label: tr("Send to"), type: "select", get: (c: any) => c.audience_source || "leads", options: Object.entries(AUDIENCE_LABELS).map(([value, label]) => ({ value, label })) },
    { key: "target_audience", label: tr("Audience note"), type: "text" },
    { key: "sent_count", label: tr("Sent"), type: "number", get: (c: any) => c.sent_count || 0 },
    { key: "scheduled_at", label: tr("Scheduled date"), type: "date" },
    { key: "createdAt", label: tr("Created date"), type: "date" },
    { key: "recurring", label: tr("Monthly (recurring)"), type: "preset", test: (c: any) => !!c.recurring },
    { key: "running", label: tr("Sending now"), type: "preset", test: (c: any) => c.status === "InProgress" },
    { key: "not_sent", label: tr("Not sent yet"), type: "preset", test: (c: any) => !c.sent_count },
    { key: "problem", label: tr("Failed or cancelled"), type: "preset", test: (c: any) => c.status === "Failed" || c.status === "Cancelled" },
  ], []);
  const campaigns = applyRuleFilter(allCampaigns, ruleFilter, campaignFilterFields).filter((c: any) => inDateFilter(c.createdAt, dateFilter));

  const triggerMutation = useMutation({
    mutationFn: (id: string) => whatsappCampaignService.triggerCampaign(id),
    onSuccess: () => {
      toast({ title: tr("Campaign triggered") });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-campaigns"] });
    },
    onError: (err: any) => toast({ title: tr("Trigger failed"), description: err.message, variant: "destructive" }),
  });

  // Sends are real WhatsApp messages, so always show who will get them first.
  const confirmAndTrigger = async (c: any) => {
    let count: number | null = null;
    try {
      const preview = await whatsappCampaignService.previewAudience({
        templateId: c.template_id,
        audienceSource: c.audience_source,
        targetAudience: c.target_audience,
        leadStatusIds: c.lead_status_ids,
        leadSourceIds: c.lead_source_ids,
        leadIds: c.lead_ids,
        customerIds: c.customer_ids,
        recipients: c.recipients,
      });
      count = preview?.count ?? null;
    } catch {
      count = null;
    }
    const who = count === null ? "its audience" : `${count} ${count === 1 ? "person" : "people"}`;
    if (count === 0) {
      toast({ title: tr("Nobody to send to"), description: tr("This campaign's audience has no valid numbers."), variant: "destructive" });
      return;
    }
    if (window.confirm(`Send "${c.name}" to ${who} now?`)) triggerMutation.mutate(c._id);
  };

  const stopMutation = useMutation({
    mutationFn: (id: string) => whatsappCampaignService.stopCampaign(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["whatsapp-campaigns"] }),
  });

  const resetMutation = useMutation({
    mutationFn: (id: string) => whatsappCampaignService.resetCampaign(id),
    onSuccess: () => {
      toast({ title: tr("Campaign reset"), description: tr("You can edit or trigger it again.") });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-campaigns"] });
    },
    onError: (err: any) => toast({ title: tr("Reset failed"), description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => whatsappCampaignService.deleteCampaign(id),
    onSuccess: () => {
      toast({ title: tr("Campaign deleted") });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-campaigns"] });
    },
  });

  return (
    <div className="space-y-4">
      {funnel && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card className="cursor-pointer transition-colors hover:border-primary/50 hover:bg-muted/40" title="Show all sent messages" onClick={() => onOpenLogs("all")}><CardContent className="py-4"><div className="text-2xl font-semibold">{funnel.sent + funnel.delivered + funnel.read + funnel.failed}</div><div className="text-xs text-muted-foreground">{tr("Total Sent")}</div></CardContent></Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/50 hover:bg-muted/40" title="Show delivered messages" onClick={() => onOpenLogs("Delivered")}><CardContent className="py-4"><div className="text-2xl font-semibold">{funnel.delivered + funnel.read}</div><div className="text-xs text-muted-foreground">{tr("Delivered (")}{funnel.deliveredRate}%)</div></CardContent></Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/50 hover:bg-muted/40" title="Show read messages" onClick={() => onOpenLogs("Read")}><CardContent className="py-4"><div className="text-2xl font-semibold">{funnel.read}</div><div className="text-xs text-muted-foreground">{tr("Read (")}{funnel.readRate}%)</div></CardContent></Card>
          <Card className="cursor-pointer transition-colors hover:border-primary/50 hover:bg-muted/40" title="Show failed messages and their reasons" onClick={() => onOpenLogs("Failed")}><CardContent className="py-4"><div className="text-2xl font-semibold text-red-600">{funnel.failed}</div><div className="text-xs text-muted-foreground">{tr("Failed")}</div></CardContent></Card>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <RuleFilter
          moduleKey="whatsapp-marketing"
          fields={campaignFilterFields}
          value={ruleFilter}
          onChange={setRuleFilter}
          dateFilter={{ value: dateFilter, onChange: setDateFilter, field: "Created date" }}
        />
        <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> {tr("New Campaign")}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader><TableRow><TableHead>{tr("Campaign")}</TableHead><TableHead>{tr("Status")}</TableHead><TableHead>{tr("Template")}</TableHead><TableHead>{tr("Send to")}</TableHead><TableHead className="text-right">{tr("Sent")}</TableHead><TableHead className="text-right">{tr("Actions")}</TableHead></TableRow></TableHeader>
          <TableBody>
            {!campaigns.length ? <TableEmpty colSpan={6}>{allCampaigns.length ? tr("No campaigns match the filter") : tr("No campaigns yet")}</TableEmpty> : campaigns.map((c: any) => (
              <TableRow key={c._id}>
                <TableCell className="font-semibold">{c.name} {c.recurring && <Badge variant="outline">{tr("Monthly")}</Badge>}</TableCell>
                <TableCell><Badge variant="outline" className={STATUS_STYLES[c.status]}>{c.status}</Badge></TableCell>
                <TableCell>{String(c.template_id || "").replace(/_/g, " ")}</TableCell>
                <TableCell>{AUDIENCE_LABELS[c.audience_source] || "Leads"}</TableCell>
                <TableCell className="text-right">{c.sent_count || 0}</TableCell>
                <TableCell><div className="flex items-center justify-end gap-1">
                  {c.status === "InProgress" ? (
                    <>
                      <Button variant="outline" size="sm" onClick={() => stopMutation.mutate(c._id)}>
                        <Square className="h-3.5 w-3.5 mr-1" /> {tr("Stop")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Use only if this campaign is stuck (e.g. after a server restart)"
                        onClick={() => window.confirm("Reset this campaign? Use this only if it is stuck in InProgress.") && resetMutation.mutate(c._id)}
                      >
                        {tr("Reset")}
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" size="sm" disabled={triggerMutation.isPending} onClick={() => confirmAndTrigger(c)}>
                      <Play className="h-3.5 w-3.5 mr-1" /> {c.status === "Completed" || c.status === "Cancelled" ? "Re-send" : "Trigger"}
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" aria-label={`${tr("Edit")}: ${c.name}`} onClick={() => { setEditing(c); setFormOpen(true); }}><Edit2 className="h-4 w-4 text-primary" /></Button>
                  <Button variant="ghost" size="icon" aria-label={`${tr("Delete")}: ${c.name}`} onClick={() => window.confirm(`${tr("Delete this campaign?")} ${c.name}`) && deleteMutation.mutate(c._id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <CampaignForm open={formOpen} onOpenChange={setFormOpen} campaign={editing} businessName={businessName} />
    </div>
  );
}

const WhatsAppMarketing = () => {
  const unreadCount = useWhatsAppUnread();
  const [tab, setTab] = useState("campaigns");
  const [startWith, setStartWith] = useState("");
  const started = useCallback(() => setStartWith(""), []);
  const { user } = usePermissions();
  const businessName = (user as any)?.tenant?.company_name;
  const [logsFilter, setLogsFilter] = useState({ status: "all", n: 0 });
  const openLogs = (status: string) => {
    setLogsFilter((f) => ({ status, n: f.n + 1 }));
    setTab("logs");
  };

  return (
    <DashboardLayout>
      <div className={tab === "inbox" ? "space-y-3" : "space-y-4 sm:p-2"}>
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <MessageCircle className="h-6 w-6 text-emerald-600" /> {tr("WhatsApp Marketing")}
          </h1>
          {tab !== "inbox" && <p className="text-sm text-muted-foreground">{tr("Campaigns, conversations and delivery tracking over WhatsApp Business Cloud API.")}</p>}
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="campaigns">{tr("Campaigns")}</TabsTrigger>
            {hasAutoMessages(user) && <TabsTrigger value="auto">{tr("Auto Messages")}</TabsTrigger>}
            <TabsTrigger value="templates">{tr("Templates")}</TabsTrigger>
            <TabsTrigger value="inbox">
              {tr("Inbox")} {unreadCount > 0 && <Badge variant="destructive" className="ml-1.5">{unreadCount}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="logs">{tr("Sent Messages")}</TabsTrigger>
            <TabsTrigger value="conditions">{tr("Audience Rules")}</TabsTrigger>
            <TabsTrigger value="connect">{tr("Connect")}</TabsTrigger>
          </TabsList>

          <TabsContent value="campaigns"><CampaignsTab onOpenLogs={openLogs} startWith={startWith} onStarted={started} businessName={businessName} /></TabsContent>
          {hasAutoMessages(user) && <TabsContent value="auto"><AutoMessagesPanel businessName={businessName} onConnect={() => setTab("connect")} /></TabsContent>}
          <TabsContent value="templates"><TemplatesPanel businessName={businessName} onUse={(id) => { setStartWith(id); setTab("campaigns"); }} /></TabsContent>
          <TabsContent value="inbox" className="mt-3"><WhatsAppChat businessName={businessName} /></TabsContent>
          <TabsContent value="logs"><WhatsAppLogs key={logsFilter.n} initialStatus={logsFilter.status} /></TabsContent>
          <TabsContent value="conditions"><TemplateConditionsPanel /></TabsContent>
          <TabsContent value="connect"><ConnectAccountPanel /></TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default WhatsAppMarketing;
