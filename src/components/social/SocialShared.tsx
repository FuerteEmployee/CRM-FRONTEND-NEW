import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Link2, RefreshCw } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatDateTime as formatTenantDateTime } from "@/lib/dateFormat";
import { PLATFORM_BRAND, PlatformLogo } from "./PlatformLogo";
import { tr } from "@/lib/i18nText";
import { DateFilter } from "@/components/ui/date-filter";
import { RuleFilter, type FilterField, type FilterState } from "@/components/ui/rule-filter";
import { ALL_DATES, dateFilterDays, type DateFilterValue } from "@/lib/dateRange";

export { PlatformLogo, SocialAccountAvatar, platformColor, platformLabel } from "./PlatformLogo";

export type SocialPlatform = "facebook" | "instagram" | "linkedin" | "youtube";

export const SOCIAL_PLATFORMS: SocialPlatform[] = ["facebook", "instagram", "linkedin", "youtube"];

export const isSocialPlatform = (p: unknown): p is SocialPlatform =>
  typeof p === "string" && (SOCIAL_PLATFORMS as string[]).includes(p);

export const PLATFORM_META: Record<
  SocialPlatform,
  { label: string; brandColor: string; colorClass: string; badgeClass: string }
> = {
  facebook: {
    label: "Facebook",
    brandColor: PLATFORM_BRAND.facebook.color,
    colorClass: "text-[#1877F2]",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900",
  },
  instagram: {
    label: "Instagram",
    brandColor: PLATFORM_BRAND.instagram.color,
    colorClass: "text-[#E1306C]",
    badgeClass: "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-900",
  },
  linkedin: {
    label: "LinkedIn",
    brandColor: PLATFORM_BRAND.linkedin.color,
    colorClass: "text-[#0A66C2]",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900",
  },
  youtube: {
    label: "YouTube",
    brandColor: PLATFORM_BRAND.youtube.color,
    colorClass: "text-[#FF0000]",
    badgeClass: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900",
  },
};

export function PlatformBadge({ platform, className }: { platform: string; className?: string }) {
  const meta = PLATFORM_META[platform as SocialPlatform];
  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 font-medium whitespace-nowrap pl-1 pr-2 py-0.5", meta?.badgeClass || "", className)}
    >
      <PlatformLogo platform={platform} size={14} decorative />
      <span>{meta?.label || platform || "Unknown"}</span>
    </Badge>
  );
}

export function ConnectionStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    connected: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300",
    expired: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300",
    revoked: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300",
    error: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300",
    disconnected: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300",
  };
  const dot: Record<string, string> = {
    connected: "bg-emerald-500",
    expired: "bg-amber-500",
    revoked: "bg-red-500",
    error: "bg-red-500",
    disconnected: "bg-slate-400",
  };
  return (
    <Badge variant="outline" className={cn("capitalize gap-1.5 whitespace-nowrap", styles[status] || "")}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot[status] || "bg-slate-400")} aria-hidden />
      {status || "unknown"}
    </Badge>
  );
}

// Explicitly differentiates unavailable (null/undefined) metrics from real 0.
export function MetricValue({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return (
      <span
        className={`text-xs text-muted-foreground italic ${className}`}
        title={tr("Metric not provided by this platform's API or current permissions")}
      >
        N/A
      </span>
    );
  }
  return <span className={className}>{Number(value).toLocaleString()}</span>;
}

/** Date + time in the tenant's configured format; "Never" when empty. */
export function formatDateTime(value?: string | null) {
  if (!value) return "Never";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return formatTenantDateTime(value);
}

/* ------------------------------------------------------------------ */
/* Page building blocks                                                 */
/* ------------------------------------------------------------------ */

export function SocialPageHeader({
  icon: Icon,
  title,
  description,
  actions,
}: {
  icon: React.ElementType;
  title: string;
  description: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Icon className="h-6 w-6 text-primary shrink-0" /> <span className="truncate">{title}</span>
        </h1>
        <p className="text-muted-foreground text-sm font-medium mt-1">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function SocialLastSync({ value }: { value?: string | null }) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-3 py-1 text-xs text-muted-foreground">
      <RefreshCw className="h-3.5 w-3.5" />
      <span>{tr("Last sync:")} {formatDateTime(value)}</span>
    </div>
  );
}

/** Row of the four platform logos — used in empty states and headers. */
export function PlatformLogoRow({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <div className={cn("flex items-center justify-center gap-2", className)}>
      {SOCIAL_PLATFORMS.map((p) => (
        <PlatformLogo key={p} platform={p} size={size} />
      ))}
    </div>
  );
}

export function SocialEmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  showLogos = false,
  compact = false,
}: {
  icon?: React.ElementType;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  showLogos?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={cn("flex flex-col items-center justify-center text-center px-4", compact ? "py-8" : "py-14")}
      data-testid="social-empty-state"
    >
      {showLogos ? (
        <PlatformLogoRow size={compact ? 22 : 28} className="mb-4" />
      ) : (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Icon className="h-6 w-6 text-muted-foreground" />
        </div>
      )}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description && <p className="mt-1 max-w-md text-xs text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}

/**
 * Shortcut buttons for empty pages: "Connect an account" (admins only — the
 * Connected Accounts page is admin-only in the sidebar) and "Open Sync Management".
 */
export function SocialEmptyActions({ showSync = true }: { showSync?: boolean }) {
  const { isAdmin, user } = usePermissions();
  const admin = isAdmin || !!(user as any)?.is_superadmin;
  return (
    <>
      {admin && (
        <Button size="sm" asChild>
          <Link to="../accounts" relative="path">
            <Link2 className="h-3.5 w-3.5 mr-1" /> {tr("Connect an account")}
          </Link>
        </Button>
      )}
      {showSync && (
        <Button size="sm" variant="outline" asChild>
          <Link to="../sync" relative="path">
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> {tr("Open Sync Management")}
          </Link>
        </Button>
      )}
    </>
  );
}

export function SocialErrorState({
  message,
  onRetry,
  retrying,
}: {
  message?: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <Card className="border-destructive/40">
      <CardContent className="flex flex-col items-start gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{message || "Something went wrong while loading this data."}</span>
        </div>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry} disabled={retrying}>
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", retrying && "animate-spin")} /> {tr("Retry")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function SocialStatCard({
  label,
  icon: Icon,
  value,
  metric,
  isMetric = false,
  sub,
  iconClassName = "text-primary bg-primary/10",
  onClick,
}: {
  label: string;
  icon?: React.ElementType;
  /** Always-available counts (0 is a real zero). */
  value?: number;
  /** Platform metrics where null/undefined means "not available" (shows N/A). */
  metric?: number | null;
  isMetric?: boolean;
  sub?: React.ReactNode;
  iconClassName?: string;
  /** Makes the whole card a button (drill-down). */
  onClick?: () => void;
}) {
  const clickable = typeof onClick === "function";
  return (
    <Card
      className={cn("shadow-sm", clickable && "cursor-pointer transition hover:shadow-md hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}
      {...(clickable
        ? {
            role: "button",
            tabIndex: 0,
            "aria-label": `${label}: view details`,
            onClick,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick!();
              }
            },
          }
        : {})}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground leading-tight">{label}</p>
          {Icon && (
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", iconClassName)}>
              <Icon className="h-4 w-4" />
            </span>
          )}
        </div>
        <div className="mt-1 text-2xl font-bold tabular-nums">
          {isMetric ? <MetricValue value={metric} /> : Number(value ?? 0).toLocaleString()}
        </div>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export function SocialPagination({
  page,
  totalPages,
  total,
  noun,
  onPrev,
  onNext,
  canPrev,
  canNext,
}: {
  page: number;
  totalPages: number;
  total: number;
  noun: string;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
      <span className="text-muted-foreground">
        {tr("Page")} {page} of {Math.max(1, totalPages || 1)} ({Number(total || 0).toLocaleString()} {noun})
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={!canPrev} onClick={onPrev}>
          <ChevronLeft className="h-4 w-4 mr-0.5" /> {tr("Previous")}
        </Button>
        <Button size="sm" variant="outline" disabled={!canNext} onClick={onNext}>
          {tr("Next")} <ChevronRight className="h-4 w-4 ml-0.5" />
        </Button>
      </div>
    </div>
  );
}

/** Platform dropdown with the brand logo next to every option. */
export function PlatformSelect({
  value,
  onChange,
  allLabel = "All Platforms",
  className = "w-full sm:w-[180px]",
  facebookLabel = "Facebook Pages",
}: {
  value: string;
  onChange: (v: string) => void;
  allLabel?: string;
  className?: string;
  facebookLabel?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className} aria-label={tr("Platform")}>
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">
          <span className="flex items-center gap-2">
            <span className="flex -space-x-1">
              {SOCIAL_PLATFORMS.map((p) => (
                <PlatformLogo key={p} platform={p} size={12} decorative />
              ))}
            </span>
            {allLabel}
          </span>
        </SelectItem>
        {SOCIAL_PLATFORMS.map((p) => (
          <SelectItem key={p} value={p}>
            <span className="flex items-center gap-2">
              <PlatformLogo platform={p} size={16} decorative />
              {p === "facebook" ? facebookLabel : PLATFORM_META[p].label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function SocialFiltersBar({
  platform,
  onPlatformChange,
  from,
  to,
  onFromChange,
  onToChange,
  search,
  onSearchChange,
  searchPlaceholder = "Search...",
  extra,
  ruleFilter,
}: {
  platform: string;
  onPlatformChange: (v: string) => void;
  from?: string;
  to?: string;
  onFromChange?: (v: string) => void;
  onToChange?: (v: string) => void;
  search?: string;
  onSearchChange?: (v: string) => void;
  searchPlaceholder?: string;
  extra?: React.ReactNode;
  /** "Filter" button rules; when given, the date filter is its Date tab (one button). */
  ruleFilter?: { moduleKey: string; fields: FilterField[]; value: FilterState | null; onChange: (v: FilterState | null) => void };
}) {
  // One date filter (Today … 12 months, Custom, Clear) instead of two date boxes;
  // pages still get plain YYYY-MM-DD from / to.
  const [dates, setDates] = React.useState<DateFilterValue>(() =>
    from || to ? { period: "custom", from: from || to, to: to || from } : ALL_DATES
  );
  const onDates = (v: DateFilterValue) => {
    setDates(v);
    const d = dateFilterDays(v);
    onFromChange?.(d?.from || "");
    onToChange?.(d?.to || "");
  };
  return (
    <Card className="shadow-sm">
      <CardContent className="p-3">
        <div className="flex flex-wrap items-center gap-2 [&>*]:max-w-full">
          <PlatformSelect value={platform} onChange={onPlatformChange} />

          {onSearchChange && (
            // The Input wraps itself in a full-width box (for the mic); size the box here.
            <div className="w-full sm:w-[260px]">
              <Input
                placeholder={searchPlaceholder}
                value={search || ""}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
          )}
          {ruleFilter ? (
            <RuleFilter
              {...ruleFilter}
              className="h-10 w-10"
              dateFilter={onFromChange || onToChange ? { value: dates, onChange: onDates, field: "Date" } : undefined}
            />
          ) : (
            (onFromChange || onToChange) && <DateFilter value={dates} onChange={onDates} field="Date" className="h-10" />
          )}
          {extra}
        </div>
      </CardContent>
    </Card>
  );
}
