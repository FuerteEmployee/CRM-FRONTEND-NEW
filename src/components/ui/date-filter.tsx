import { useEffect, useState } from "react";
import { Check, Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ALL_DATES, DATE_PERIODS, type DateFilterValue } from "@/lib/dateRange";
import { formatDate } from "@/lib/dateFormat";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

/** Short text for an applied date filter ("7 days", "01-12-2026 – 05-12-2026"). */
export const dateFilterLabel = (value: DateFilterValue) =>
  value.period === "custom"
    ? `${formatDate(value.from)} – ${formatDate(value.to)}`
    : tr(DATE_PERIODS.find((p) => p.value === value.period)?.label || "");

/**
 * The list of periods, From / To after "Custom range" (used once Apply is
 * pressed) and Clear. Shown by DateFilter and inside the RuleFilter menu.
 * `onDone` runs after a choice is applied (to close the menu).
 */
export function DatePeriodPanel({
  value,
  onChange,
  field,
  onDone,
}: {
  value: DateFilterValue;
  onChange: (v: DateFilterValue) => void;
  field: string;
  onDone?: () => void;
}) {
  // Start from what is applied now, not from dates typed but never applied.
  const [custom, setCustom] = useState(value.period === "custom");
  const [from, setFrom] = useState(value.from || "");
  const [to, setTo] = useState(value.to || "");
  useEffect(() => {
    setCustom(value.period === "custom");
    setFrom(value.from || "");
    setTo(value.to || "");
  }, [value.period, value.from, value.to]);

  const active = value.period !== "all";
  const wrongOrder = !!from && !!to && to < from;
  const pick = (v: DateFilterValue) => { onChange(v); onDone?.(); };

  return (
    <div>
      <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-muted-foreground">{tr(field)}</p>
      {DATE_PERIODS.map((p) => {
        const on = p.value === "custom" ? custom : !custom && value.period === p.value;
        return (
          <button
            key={p.value}
            type="button"
            aria-pressed={on}
            onClick={() => (p.value === "custom" ? setCustom(true) : pick({ period: p.value }))}
            className={cn("flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-muted", on && "bg-primary/10 font-semibold text-primary hover:bg-primary/10")}
          >
            {tr(p.label)}
            {on && <Check className="h-3.5 w-3.5" />}
          </button>
        );
      })}
      {custom && (
        <div className="mt-1 space-y-2 border-t p-2">
          <div className="space-y-1">
            <Label htmlFor="date-filter-from" className="text-xs">{tr("From")}</Label>
            <Input id="date-filter-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-9 text-sm" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="date-filter-to" className="text-xs">{tr("To")}</Label>
            <Input
              id="date-filter-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              aria-invalid={wrongOrder}
              aria-describedby={wrongOrder ? "date-filter-error" : undefined}
              className="h-9 text-sm"
            />
            <FieldError id="date-filter-error" message={wrongOrder ? "To date can't be before From date" : ""} />
          </div>
          <Button type="button" size="sm" className="w-full" disabled={!from || !to || wrongOrder} onClick={() => pick({ period: "custom", from, to })}>
            {tr("Apply")}
          </Button>
        </div>
      )}
      {active && (
        <button type="button" onClick={() => pick(ALL_DATES)} className="mt-1 flex w-full items-center gap-1.5 rounded-lg border-t px-2.5 py-2 text-left text-sm text-muted-foreground hover:bg-muted">
          <X className="h-3.5 w-3.5" /> {tr("Clear")}
        </button>
      )}
    </div>
  );
}

/**
 * Filter button for a list that has only a date filter: the same funnel icon
 * as RuleFilter, opening the period list. Lists with saved filters too pass
 * the date to RuleFilter instead (one button for both).
 * `field` says which date it filters by, e.g. "Invoice date".
 */
export function DateFilter({
  value,
  onChange,
  field,
  className,
}: {
  value: DateFilterValue;
  onChange: (v: DateFilterValue) => void;
  field: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const active = value.period !== "all";
  const label = dateFilterLabel(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={active ? `${tr("Date filter")}: ${label}` : tr("Date filter")}
          title={`${tr("Date filter")} (${tr(field)})`}
          data-active={active}
          className={cn("h-9 shrink-0 gap-1.5 rounded-lg px-2.5 text-xs font-semibold", active && "border-primary bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary", className)}
        >
          <Filter className="h-4 w-4 shrink-0" />
          {active && <span className="max-w-[11rem] truncate">{label}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} className="w-60 rounded-xl p-1.5">
        {open && <DatePeriodPanel value={value} onChange={onChange} field={field} onDone={() => setOpen(false)} />}
      </PopoverContent>
    </Popover>
  );
}
