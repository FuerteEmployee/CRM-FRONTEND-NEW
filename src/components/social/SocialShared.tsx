import React from "react";
import { Facebook, Instagram, Linkedin, Youtube, Globe } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type SocialPlatform = "facebook" | "instagram" | "linkedin" | "youtube";

export const PLATFORM_META: Record<
  SocialPlatform,
  { label: string; colorClass: string; badgeClass: string; Icon: React.ElementType }
> = {
  facebook: {
    label: "Facebook",
    colorClass: "text-blue-600",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300",
    Icon: Facebook,
  },
  instagram: {
    label: "Instagram",
    colorClass: "text-pink-600",
    badgeClass: "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300",
    Icon: Instagram,
  },
  linkedin: {
    label: "LinkedIn",
    colorClass: "text-sky-700",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300",
    Icon: Linkedin,
  },
  youtube: {
    label: "YouTube",
    colorClass: "text-red-600",
    badgeClass: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300",
    Icon: Youtube,
  },
};

export function PlatformBadge({ platform }: { platform: string }) {
  const meta = PLATFORM_META[platform as SocialPlatform];
  const Icon = meta?.Icon || Globe;
  return (
    <Badge variant="outline" className={`gap-1 font-medium ${meta?.badgeClass || ""}`}>
      <Icon className="h-3 w-3" />
      <span>{meta?.label || platform}</span>
    </Badge>
  );
}

export function ConnectionStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    connected: "bg-emerald-50 text-emerald-700 border-emerald-200",
    expired: "bg-amber-50 text-amber-700 border-amber-200",
    revoked: "bg-red-50 text-red-700 border-red-200",
    error: "bg-red-50 text-red-700 border-red-200",
    disconnected: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <Badge variant="outline" className={`capitalize ${styles[status] || ""}`}>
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
        title="Metric not provided by this platform's API or current permissions"
      >
        N/A
      </span>
    );
  }
  return <span className={className}>{Number(value).toLocaleString()}</span>;
}

export function formatDateTime(value?: string | null) {
  if (!value) return "Never";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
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
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select value={platform} onValueChange={onPlatformChange}>
        <SelectTrigger className="w-[170px]">
          <SelectValue placeholder="All Platforms" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Platforms</SelectItem>
          <SelectItem value="facebook">Facebook Pages</SelectItem>
          <SelectItem value="instagram">Instagram</SelectItem>
          <SelectItem value="linkedin">LinkedIn</SelectItem>
          <SelectItem value="youtube">YouTube</SelectItem>
        </SelectContent>
      </Select>

      {onFromChange && (
        <Input
          type="date"
          aria-label="From date"
          value={from || ""}
          onChange={(e) => onFromChange(e.target.value)}
          className="w-[155px]"
        />
      )}
      {onToChange && (
        <Input
          type="date"
          aria-label="To date"
          value={to || ""}
          onChange={(e) => onToChange(e.target.value)}
          className="w-[155px]"
        />
      )}
      {onSearchChange && (
        <Input
          placeholder={searchPlaceholder}
          value={search || ""}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-[230px]"
        />
      )}
      {extra}
    </div>
  );
}
