import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";

import { whatsappCampaignService } from "@/api/services/whatsappCampaign.service";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableContainer, TableEmpty, TablePagination } from "@/components/ui/table";
import { tr } from "@/lib/i18nText";
import { AUTO_MESSAGES } from "@/lib/salesOrders";

const ORDINALS = ["First message", "Second message", "Third message", "Fourth message", "Fifth message"];
/** Day by day: "Day 2 · First message". Before several were possible, each was the first. */
const whichMessage = (log: any) => {
  if (log.auto_trigger !== "cart_reminder") return "";
  const n = log.reminder_no || 1;
  return `${tr("Day {{n}}", { n: log.reminder_day || 1 })} · ${ORDINALS[n - 1] ? tr(ORDINALS[n - 1]) : tr("Message {{n}}", { n })}`;
};
const whatWasSent = (log: any) => (log.is_test ? tr("Test message") : log.auto_trigger === "cart_reminder" ? tr("Cart reminder") : log.auto_trigger ? tr(AUTO_MESSAGES[log.auto_trigger] || log.auto_trigger) : tr("Campaign"));
const sentAt = (v: string) => new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

const STATUS_STYLES: Record<string, string> = {
  Sent: "bg-slate-50 text-slate-600 border-slate-200",
  Delivered: "bg-blue-50 text-blue-600 border-blue-200",
  Read: "bg-emerald-50 text-emerald-600 border-emerald-200",
  Failed: "bg-red-50 text-red-600 border-red-200",
  OptedOut: "bg-amber-50 text-amber-600 border-amber-200",
};

// `initialStatus` lets the Campaigns tab cards open this list pre-filtered;
// the parent remounts it (via key) whenever a different card is clicked.
export function WhatsAppLogs({ initialStatus = "all" }: { initialStatus?: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>(initialStatus);
  const [search, setSearch] = useState("");

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["whatsapp-logs", page, status, search],
    queryFn: () =>
      whatsappCampaignService.getLogs({
        page,
        limit: 50,
        ...(status !== "all" ? { status } : {}),
        ...(search ? { search } : {}),
      }),
    refetchInterval: 10000,
  });

  const logs = data?.data || [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <Input
            placeholder={tr("Search mobile number…")}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="max-w-xs"
          />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tr("All statuses")}</SelectItem>
              <SelectItem value="Sent">{tr("Sent")}</SelectItem>
              <SelectItem value="Delivered">{tr("Delivered")}</SelectItem>
              <SelectItem value="Read">{tr("Read")}</SelectItem>
              <SelectItem value="Failed">{tr("Failed")}</SelectItem>
              <SelectItem value="OptedOut">{tr("Opted Out")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs text-muted-foreground flex items-center gap-1 font-normal">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            {tr("Live auto-refresh")}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            title="Refresh logs now"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />
            {tr("Refresh")}
          </Button>
        </div>
      </div>

      <TableContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{tr("Mobile")}</TableHead>
            <TableHead>{tr("What was sent")}</TableHead>
            <TableHead>{tr("Which message")}</TableHead>
            <TableHead>{tr("Status")}</TableHead>
            <TableHead>{tr("Error")}</TableHead>
            <TableHead>{tr("Sent At")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">{tr("Loading…")}</TableCell></TableRow>
          ) : logs.length === 0 ? (
            <TableEmpty colSpan={6}>{tr("No messages yet")}</TableEmpty>
          ) : (
            logs.map((log: any) => (
              <TableRow key={log._id}>
                <TableCell>{log.mobile}</TableCell>
                <TableCell><span className="block font-medium">{whatWasSent(log)}</span><span className="block text-xs text-muted-foreground">{log.template_id}</span></TableCell>
                <TableCell>{whichMessage(log) ? <Badge variant="outline" className="whitespace-nowrap border-violet-200 bg-violet-50 text-violet-700">{whichMessage(log)}</Badge> : "—"}</TableCell>
                <TableCell><Badge variant="outline" className={STATUS_STYLES[log.status]}>{tr(log.status === "OptedOut" ? "Opted Out" : log.status)}</Badge></TableCell>
                <TableCell className="text-red-600">{log.error || "—"}</TableCell>
                <TableCell className="text-muted-foreground">{sentAt(log.sent_at || log.createdAt)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <TablePagination page={page} pageSize={50} total={data?.total || 0} onPageChange={setPage} />
      </TableContainer>
    </div>
  );
}
