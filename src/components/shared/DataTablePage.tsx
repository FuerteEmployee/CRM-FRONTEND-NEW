import React from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { DataTable, DataTableColumn } from "./DataTable";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";
import { autoFilterFields } from "@/lib/autoFilterFields";

interface DataTablePageProps<T> {
  title: string;
  subtitle?: string;
  addLabel?: string;
  onAdd?: () => void;
  columns: DataTableColumn<T>[];
  data: T[];
  isLoading?: boolean;
  onEdit?: (item: T) => void;
  onDelete?: (item: T) => void;
  onRefresh?: () => void;
  searchPlaceholder?: string;
  idField?: keyof T | string;
  showIdColumn?: boolean;
  children?: React.ReactNode;
  renderCustomActions?: (item: T) => React.ReactNode;
  headerActions?: React.ReactNode;
  toolbarActions?: React.ReactNode;
  enableBulkActions?: boolean;
  onBulkDelete?: (items: T[]) => void;
  bulkActions?: { label: string; value: string; action: (items: T[]) => void }[];
  /** "Filter" button: saved-filter list key (default: from the title) and its fields (default: from the columns). */
  filterKey?: string;
  filterFields?: FilterField[];
  /** Hide the Filter button (e.g. tiny fixed lists). */
  disableFilter?: boolean;
}

export function DataTablePage<T extends Record<string, any>>({
  title,
  subtitle,
  addLabel,
  onAdd,
  columns,
  data,
  isLoading,
  onEdit,
  onDelete,
  onRefresh,
  searchPlaceholder = "Search...",
  idField = "_id",
  showIdColumn = true,
  children,
  renderCustomActions,
  headerActions,
  toolbarActions,
  enableBulkActions,
  onBulkDelete,
  bulkActions,
  filterKey,
  filterFields,
  disableFilter,
}: DataTablePageProps<T>) {
  const moduleKey = filterKey || `setup-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  const [ruleFilter, setRuleFilter] = useRuleFilter(moduleKey);
  const fields = React.useMemo(() => filterFields || autoFilterFields(columns as any, data || []), [filterFields, columns, data]);
  const rows = React.useMemo(() => applyRuleFilter(data || [], ruleFilter, fields), [data, ruleFilter, fields]);
  const showFilter = !disableFilter && fields.length > 0;
  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">{title}</h1>
            {subtitle && (
              <p className="text-muted-foreground text-sm">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {headerActions}
            {onAdd && (
              <Button
                onClick={onAdd}
                className="rounded-xl font-black gap-2 shadow-lg shadow-primary/20 px-6 h-11 uppercase text-xs tracking-widest bg-primary hover:bg-primary/90 text-primary-foreground flex items-center transition-all duration-300 active:scale-95"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {addLabel || `New ${title.slice(0, -1)}`}
                </span>
              </Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={rows}
          isLoading={isLoading}
          onEdit={onEdit}
          onDelete={onDelete}
          onRefresh={onRefresh}
          searchPlaceholder={searchPlaceholder}
          idField={idField}
          showIdColumn={showIdColumn}
          renderCustomActions={renderCustomActions}
          toolbarActions={
            showFilter ? (
              <>
                <RuleFilter moduleKey={moduleKey} fields={fields} value={ruleFilter} onChange={setRuleFilter} />
                {toolbarActions}
              </>
            ) : toolbarActions
          }
          enableBulkActions={enableBulkActions}
          onBulkDelete={onBulkDelete}
          bulkActions={bulkActions}
        >
          {children}
        </DataTable>
      </div>
    </DashboardLayout>
  );
}
