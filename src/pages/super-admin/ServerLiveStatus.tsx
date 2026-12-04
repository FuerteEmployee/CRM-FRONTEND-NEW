// Clickable Online / Offline / Update Needed badge for a connected client
// server. A click runs a live check (POST /connected-servers/:id/live-check)
// and shows the result in a popover: reachable or not, response time, server
// version/uptime, and whether the company exists on that server.
import { useState, type ElementType, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, format } from "date-fns";
import {
  AlertTriangle, CheckCircle2, ChevronDown, Loader2, RefreshCw, Wifi, WifiOff, XCircle,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  SA_KEY,
  checkConnectedServerLive,
  type ConnectedServerLiveCheck,
} from "@/lib/superAdminQueries";
import { formatUptime } from "@/lib/serverAnalyticsFormat";
import { serverHost } from "./SeparateServerPanel";

type Props = {
  tenantId: string;
  remoteUrl?: string;
  online: boolean;
  outdated?: boolean;
  /** A saved snapshot exists (shown as "Cached" when offline). */
  hasSnapshot?: boolean;
  lastError?: string;
  lastSuccessAt?: string | null;
  size?: "sm" | "md";
};

const responseCls = (ms: number) =>
  ms < 500 ? "text-emerald-700" : ms < 2000 ? "text-amber-700" : "text-red-600";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-xs">
      <span className="text-gray-400 shrink-0">{label}</span>
      <span className="font-medium text-gray-800 text-right break-all">{children}</span>
    </div>
  );
}

export function ServerLiveStatus({
  tenantId, remoteUrl, online, outdated, hasSnapshot, lastError, lastSuccessAt, size = "sm",
}: Props) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ConnectedServerLiveCheck | null>(null);
  const [failure, setFailure] = useState("");

  const runCheck = async () => {
    setChecking(true);
    setFailure("");
    try {
      const r = await checkConnectedServerLive(tenantId);
      setResult(r);
      // The backend wrote online/offline into the saved snapshots: refresh lists.
      qc.invalidateQueries({ queryKey: [...SA_KEY, "connected-servers"] });
    } catch (err: any) {
      setFailure(err?.message || "Live check failed");
    } finally {
      setChecking(false);
    }
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) runCheck();
  };

  // Until the list refreshes, the latest live result decides the badge.
  const isOnline = result ? result.online : online;
  const pad = size === "md" ? "px-2.5 py-0.5" : "px-2 py-0.5";

  let badgeCls: string;
  let BadgeIcon: ElementType;
  let label: string;
  if (!isOnline) {
    badgeCls = "bg-red-50 text-red-700 border-red-200 hover:bg-red-100";
    BadgeIcon = WifiOff;
    label = `Offline${hasSnapshot ? (size === "md" ? " (Cached Snapshot)" : " (Cached)") : ""}`;
  } else if (outdated) {
    badgeCls = "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100";
    BadgeIcon = AlertTriangle;
    label = "Update Needed";
  } else {
    badgeCls = "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100";
    BadgeIcon = Wifi;
    label = "Online";
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Click to check this server live"
          aria-label={`${label} - check live status`}
          className={`inline-flex items-center gap-1 ${pad} rounded-full text-xs font-semibold border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${badgeCls}`}
        >
          {checking ? <Loader2 className="h-3 w-3 animate-spin" /> : <BadgeIcon className="h-3 w-3" />}
          {label}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <p className="text-sm font-semibold text-gray-900">Live Status</p>
          <p className="text-[11px] text-gray-500 font-mono truncate">{serverHost(result?.remote_url || remoteUrl)}</p>
        </div>

        <div className="px-4 py-3">
          {checking && !result ? (
            <div className="flex items-center gap-2 text-sm text-gray-500 py-3">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              Checking server...
            </div>
          ) : failure ? (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{failure}</div>
          ) : result ? (
            <>
              <div className="flex items-center gap-2 mb-2">
                {result.online ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <XCircle className="h-5 w-5 text-red-600" />
                )}
                <span className={`text-sm font-semibold ${result.online ? "text-emerald-700" : "text-red-700"}`}>
                  {result.online ? "Server is reachable" : "Server is not reachable"}
                </span>
              </div>
              <div className="divide-y divide-gray-50">
                <Row label="Response time">
                  <span className={responseCls(result.response_ms)}>{result.response_ms} ms</span>
                </Row>
                {result.online && (
                  <>
                    <Row label="Server version">{result.version ? `v${result.version}` : "—"}</Row>
                    <Row label="Server uptime">{formatUptime(result.uptime_seconds)}</Row>
                    <Row label="Company on server">
                      {result.company_found ? (
                        <span className="text-emerald-700">
                          Found{result.remote_company?.status ? ` · ${result.remote_company.status}` : ""}
                          {result.remote_company ? ` · ${result.remote_company.staff_count} staff` : ""}
                        </span>
                      ) : (
                        <span className="text-red-600">Not found</span>
                      )}
                    </Row>
                  </>
                )}
                {!result.online && result.error && (
                  <Row label="Error"><span className="text-red-600">{result.error}</span></Row>
                )}
                {outdated && result.online && (
                  <Row label="Note"><span className="text-amber-700">Server runs old code: deploy the update to see full data</span></Row>
                )}
                <Row label="Checked at">{format(new Date(result.checked_at), "dd MMM, HH:mm:ss")}</Row>
                <Row label="Last full sync">
                  {lastSuccessAt ? formatDistanceToNow(new Date(lastSuccessAt), { addSuffix: true }) : "Never"}
                </Row>
              </div>
            </>
          ) : lastError ? (
            <div className="text-xs text-red-700">{lastError}</div>
          ) : null}
        </div>

        <div className="px-4 py-2.5 border-t border-gray-100 flex justify-end">
          <button
            type="button"
            onClick={runCheck}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
            {checking ? "Checking..." : "Check again"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
