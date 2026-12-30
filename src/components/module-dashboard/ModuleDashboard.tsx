// One layout for every module dashboard (/admin/<module>/dashboard):
//   title · date filter · List button
//   4–6 number cards → 1–2 charts → "Needs attention" list (max 10 + View all).
// A module page only says where its data and list are. Clicking a card, a
// chart bar or "View all" opens the list with exactly that filter, so the list
// shows the same count. One failing part never hides the rest.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ChevronRight, List, ListOrdered, RefreshCw } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DateFilter, dateFilterLabel } from "@/components/ui/date-filter";
import { formatDate } from "@/lib/dateFormat";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";
import type { FilterRule } from "@/components/ui/rule-filter";
import {
  dashboardParams, openListWithRules, periodFromSearch, periodToSearch, portalUrl,
  type DashAttention, type DashAttentionRow, type DashCard, type DashChart, type ModuleDashboardData,
} from "@/lib/moduleDashboard";

const PALETTE = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#65a30d", "#ea580c", "#475569"];

export interface ModuleDashboardProps {
  /** Page title, e.g. "Leads Dashboard". */
  title: string;
  /** The list page (admin path); the staff portal path is worked out. */
  listUrl: string;
  /** The list's RuleFilter module key (useRuleFilter("leads")). */
  filterKey: string;
  /** react-query key prefix. */
  queryKey: string;
  /** Which date the period filters by, e.g. "Created date". */
  dateField: string;
  fetcher: (params: Record<string, unknown>) => Promise<ModuleDashboardData>;
  /** Detail page for a "Needs attention" row (admin path; undefined = not clickable). */
  rowHref?: (row: DashAttentionRow) => string | undefined;
}

/** ₹1,200.50 for a currency code, else "<name> 1,200.50" (or just the number). */
export const formatMoney = (value: number, currency: string) => {
  const n = Number(value) || 0;
  if (/^[A-Z]{3}$/.test(currency)) {
    try {
      return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
    } catch {
      /* not a real ISO code */
    }
  }
  const num = n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return currency ? `${currency} ${num}` : num;
};

const formatValue = (c: DashCard) => {
  const v = Number(c.value) || 0;
  if (c.format === "percent") return `${v.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
  if (c.format === "money") return v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return v.toLocaleString("en-IN");
};

function PartError({ text = "Couldn't load this part" }: { text?: string }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-destructive">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      {tr(text)}
    </p>
  );
}

export function DashStatCard({ card, periodText, onOpen }: { card: DashCard; periodText: string; onOpen?: () => void }) {
  const clickable = !!onOpen && !card.error;
  const body = (
    <CardContent className="flex h-full flex-col gap-1.5 p-4">
      <span className="text-xs font-medium text-muted-foreground line-clamp-2">{tr(card.label || "")}</span>
      {card.error ? (
        <PartError />
      ) : card.money ? (
        card.money.length === 0 ? (
          <span className="text-2xl font-bold tabular-nums leading-tight">0</span>
        ) : (
          <span className="flex flex-col">
            {card.money.map((m, i) => (
              <span key={m.currency || i} className={cn("tabular-nums leading-tight", i === 0 ? "text-2xl font-bold" : "text-sm font-semibold text-muted-foreground")}>
                {formatMoney(m.value, m.currency)}
              </span>
            ))}
          </span>
        )
      ) : (
        <span className="text-2xl font-bold tabular-nums leading-tight">{formatValue(card)}</span>
      )}
      {card.money && card.value !== undefined && !card.error && (
        <span className="text-[11px] text-muted-foreground">{Number(card.value).toLocaleString("en-IN")} {tr("records")}</span>
      )}
      <span className="mt-auto text-[11px] text-muted-foreground">
        {card.scope === "now" ? tr("Now") : periodText}
      </span>
    </CardContent>
  );
  return (
    <Card
      className={cn("h-full", clickable && "cursor-pointer transition-colors hover:border-primary/60 hover:bg-muted/40")}
      {...(clickable
        ? {
            role: "button",
            tabIndex: 0,
            onClick: onOpen,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpen?.();
              }
            },
            "aria-label": `${tr(card.label || "")}: ${card.money ? card.money.map((m) => formatMoney(m.value, m.currency)).join(", ") || "0" : formatValue(card)}. ${tr("Open the list")}`,
          }
        : {})}
    >
      {body}
    </Card>
  );
}

export function DashChartCard({ chart, periodText, onOpen }: { chart: DashChart; periodText: string; onOpen: (rules?: FilterRule[] | null) => void }) {
  const data = (chart.data || []).map((d, i) => ({ ...d, fill: d.color || PALETTE[i % PALETTE.length] }));
  const series = chart.series || [];
  const empty = !chart.error && (series.length
    ? data.every((d) => series.every((s) => !Number(d[s.key])))
    : data.every((d) => !d.value));
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">{tr(chart.title)}</CardTitle>
        <p className="text-[11px] text-muted-foreground">{chart.scope === "now" ? tr("Now") : periodText}</p>
      </CardHeader>
      <CardContent className="h-64">
        {chart.error ? (
          <PartError />
        ) : empty ? (
          <p className="flex h-full items-center justify-center text-sm text-muted-foreground">{tr("No data for this period")}</p>
        ) : chart.type === "pie" ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius="45%"
                outerRadius="80%"
                onClick={(d: { payload?: { rules?: FilterRule[] | null } }) => d?.payload?.rules && onOpen(d.payload.rules)}
              >
                {data.map((d, i) => (
                  <Cell key={i} fill={d.fill} className={d.rules ? "cursor-pointer" : undefined} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={data.length > 5 ? -25 : 0} textAnchor={data.length > 5 ? "end" : "middle"} height={data.length > 5 ? 56 : 28} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip cursor={{ fillOpacity: 0.1 }} />
              {series.length ? (
                <>
                  {series.map((s, i) => (
                    <Bar key={s.key} dataKey={s.key} name={tr(s.name)} fill={PALETTE[i % PALETTE.length]} radius={[4, 4, 0, 0]} />
                  ))}
                  {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
                </>
              ) : (
                <Bar dataKey="value" name={tr("Count")} radius={[4, 4, 0, 0]} onClick={(d: { rules?: FilterRule[] | null }) => d?.rules && onOpen(d.rules)}>
                  {data.map((d, i) => (
                    <Cell key={i} fill={d.fill} className={d.rules ? "cursor-pointer" : undefined} />
                  ))}
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function DashAttentionList({
  attention, onRow, onViewAll,
}: { attention: DashAttention; onRow?: (row: DashAttentionRow) => (() => void) | undefined; onViewAll: () => void }) {
  const rows = attention.rows || [];
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          {attention.tone === "info" ? <ListOrdered className="h-4 w-4 text-primary" /> : <AlertTriangle className="h-4 w-4 text-amber-500" />}
          {tr(attention.title)}
          {!attention.error && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums">{attention.total || 0}</span>}
        </CardTitle>
        {!attention.error && (attention.total || 0) > 0 && attention.rules !== null && (
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={onViewAll}>
            {tr("View all")}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {attention.error ? (
          <PartError />
        ) : rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{tr("Nothing needs attention")}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => {
              const go = onRow?.(r);
              return (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={!go}
                  onClick={go}
                  className="flex w-full items-center gap-3 py-2 text-left hover:bg-muted/40 disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.title}</span>
                    {r.subtitle && <span className="block truncate text-xs text-muted-foreground">{r.subtitle}</span>}
                  </span>
                  {r.date && <span className={cn("shrink-0 text-xs", attention.tone === "info" ? "text-muted-foreground" : "text-destructive")}>{formatDate(r.date)}</span>}
                  {go && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                </button>
              </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ModuleDashboard({ title, listUrl, filterKey, queryKey, dateField, fetcher, rowHref }: ModuleDashboardProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const period = useMemo(() => periodFromSearch(searchParams), [searchParams]);
  const list = portalUrl(listUrl, pathname);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [queryKey, "dashboard", period],
    queryFn: () => fetcher(dashboardParams(period)),
  });

  const periodText = period.period === "all" ? tr("All time") : dateFilterLabel(period);
  const open = (rules?: FilterRule[] | null) => openListWithRules(navigate, filterKey, list, rules);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold md:text-2xl">{tr(title)}</h1>
          <p className="text-xs text-muted-foreground">{periodText}</p>
        </div>
        <div className="flex items-center gap-2">
          <DateFilter value={period} onChange={(v) => setSearchParams(periodToSearch(searchParams, v))} field={dateField} />
          <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => navigate(list)}>
            <List className="h-4 w-4" />
            {tr("List")}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-80 rounded-xl" />
            <Skeleton className="h-80 rounded-xl" />
          </div>
        </div>
      ) : isError || !data ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <p className="text-sm">{tr("Couldn't load the dashboard")}</p>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="gap-1.5">
              <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
              {tr("Try again")}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {data.cards.map((c) => (
              <DashStatCard key={c.key} card={c} periodText={periodText} onOpen={c.rules ? () => open(c.rules) : undefined} />
            ))}
          </div>
          {data.charts.length > 0 && (
            <div className={cn("grid grid-cols-1 gap-4", data.charts.length > 1 && "lg:grid-cols-2")}>
              {data.charts.map((ch) => <DashChartCard key={ch.key} chart={ch} periodText={periodText} onOpen={open} />)}
            </div>
          )}
          {data.attention && (
            <DashAttentionList
              attention={data.attention}
              onRow={rowHref ? (row) => {
                const href = rowHref(row);
                return href ? () => navigate(portalUrl(href, pathname)) : undefined;
              } : undefined}
              onViewAll={() => open(data.attention?.rules)}
            />
          )}
        </>
      )}
    </div>
  );
}

export default ModuleDashboard;
