import { useEffect, useState, useMemo } from "react";
import * as XLSX from "xlsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/hrms/components/ui/card";
import { Badge } from "@/hrms/components/ui/badge";
import { Button } from "@/hrms/components/ui/button";
import { Input } from "@/hrms/components/ui/input";
import { Skeleton } from "@/hrms/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableEmpty, TableHead, TableHeader, TableRow, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/hrms/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/hrms/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/hrms/components/ui/dialog";
import { ArrowUp, ArrowDown, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { salarySettlementService, type SalarySettlementRecord } from "@/hrms/services/salarySettlementService";
import { managingCompanyService, type ManagingCompany } from "@/hrms/services/managingCompanyService";
import { staffService } from "@/hrms/services/staffService";
import { toast } from "@/hrms/components/ui/use-toast";
import { useConfirm } from "@/hrms/contexts/ConfirmContext";
import { cn } from "@/hrms/lib/utils";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";

const SETTLEMENT_FIELDS: FilterField[] = [
  { key: "employee", label: "Employee", type: "text", get: (s: any) => (s.employeeId && typeof s.employeeId === "object" ? s.employeeId.name || "" : "") },
  { key: "company", label: "Company", type: "text", get: (s: any) => (s.managingCompanyId && typeof s.managingCompanyId === "object" ? s.managingCompanyId.name || "" : "") },
  { key: "decidedSalary", label: "Decided Salary", type: "number" },
  { key: "computedActualSalary", label: "Est. Actual", type: "number" },
  { key: "brandSlipAmount", label: "Brand Slip", type: "number" },
  { key: "settlementAmount", label: "Settlement Amount", type: "number" },
  { key: "direction", label: "Direction", type: "select", options: [{ value: "employee_to_ge", label: "Employee → Company" }, { value: "ge_to_employee", label: "Company → Employee" }, { value: "none", label: "None" }] },
  { key: "status", label: "Status", type: "select", options: [{ value: "pending_slip", label: "Pending Slip" }, { value: "pending_settlement", label: "Pending Settlement" }, { value: "settled", label: "Settled" }] },
  { key: "settledAt", label: "Settled On", type: "date" },
  { key: "p_unsettled", label: "Not settled", type: "preset", test: (s: any) => s.status !== "settled" },
  { key: "p_no_slip", label: "Brand slip missing", type: "preset", test: (s: any) => !s.brandSlipAmount },
  { key: "p_no_target", label: "No target set", type: "preset", test: (s: any) => !!s.flags?.noTargetSet },
];

// managingCompanyId / employeeId come back populated (objects) from list/history reads
const companyName = (val: string | { _id: string; name: string } | undefined) =>
  typeof val === "object" && val ? val.name : "—";

const SalarySettlementLedgerPage = () => {
  const confirm = useConfirm();
  const [settlements, setSettlements] = useState<SalarySettlementRecord[]>([]);
  const [rf, setRf] = useRuleFilter("hrms-salary-settlements");
  const visibleSettlements = useMemo(() => applyRuleFilter(settlements, rf, SETTLEMENT_FIELDS), [settlements, rf]);
  const [companies, setCompanies] = useState<ManagingCompany[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [month, setMonth] = useState<string>(String(new Date().getMonth() + 1).padStart(2, "0"));
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const [managingCompanyId, setManagingCompanyId] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [direction, setDirection] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<number | null>(null);

  // Add-to-settlement dialog state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addEmployeeId, setAddEmployeeId] = useState<string>("");
  const [isCalculating, setIsCalculating] = useState(false);

  useEffect(() => {
    loadData();
  }, [month, year, managingCompanyId, status, direction]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [settlementsData, companiesData, employeesData] = await Promise.all([
        salarySettlementService.list({
          month: Number(month),
          year: Number(year),
          managingCompanyId: managingCompanyId === "all" ? undefined : managingCompanyId,
          status: status === "all" ? undefined : status,
          direction: direction === "all" ? undefined : direction,
        }),
        managingCompanyService.list(),
        staffService.getAll(),
      ]);

      setSettlements(settlementsData);
      setCompanies(companiesData);
      setEmployees(employeesData);
    } catch (error) {
      toast({ title: tr("Error"), description: tr("Failed to load data"), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  // employeeId arrives populated ({_id, name}) from the list API; fall back
  // to the staff list for any record where it's still a raw ID string.
  const employeeName = (s: SalarySettlementRecord) => {
    const emp: any = s.employeeId;
    if (emp && typeof emp === "object" && emp.name) return emp.name;
    return employees.find((e) => String(e._id || e.id) === String(emp))?.name || "—";
  };

  // Only branch-managed employees with a managing company assigned are eligible
  const eligibleEmployees = useMemo(() => {
    const alreadyInLedger = new Set(
      settlements.map((s) => String((s.employeeId as any)?._id || s.employeeId))
    );
    return employees.filter(
      (e: any) =>
        e.salaryManagedBy === "branch" &&
        e.managingCompanyId &&
        !alreadyInLedger.has(String(e._id || e.id))
    );
  }, [employees, settlements]);

  const summary = useMemo(() => {
    let totalEmployeeToGE = 0;
    let totalGEToEmployee = 0;

    visibleSettlements.forEach((s) => {
      const amount = s.settlementAmount || 0;
      if (s.direction === "employee_to_ge") {
        totalEmployeeToGE += amount;
      } else if (s.direction === "ge_to_employee") {
        totalGEToEmployee += amount;
      }
    });

    return {
      totalEmployeeToGE,
      totalGEToEmployee,
      net: totalEmployeeToGE - totalGEToEmployee,
    };
  }, [visibleSettlements]);

  // Closing "Add to Settlement" without calculating clears the picked employee
  const closeAddDialog = () => {
    setIsAddOpen(false);
    setAddEmployeeId("");
  };

  const handleAddToSettlement = async () => {
    if (!addEmployeeId) {
      toast({ title: tr("Error"), description: tr("Select an employee")});
      return;
    }

    setIsCalculating(true);
    try {
      await salarySettlementService.calculateEstimate(addEmployeeId, Number(month), Number(year));
      toast({ title: tr("Success"), description: tr("Settlement estimate calculated") });
      setIsAddOpen(false);
      setAddEmployeeId("");
      await loadData();
    } catch (error: any) {
      toast({
        title: tr("Error"),
        description: error?.message || "Failed to calculate estimate",
        variant: "destructive",
      });
    } finally {
      setIsCalculating(false);
    }
  };

  const handleSetBrandSlipAmount = async (id: string, amount: number) => {
    setIsSaving(true);
    try {
      await salarySettlementService.setBrandSlipAmount(id, amount);
      toast({ title: tr("Success"), description: tr("Brand slip amount updated") });
      setEditingId(null);
      await loadData();
    } catch (error: any) {
      toast({
        title: tr("Error"),
        description: error?.message || "Failed to update",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleMarkSettled = async (s: SalarySettlementRecord) => {
    const id = s._id || s.id || "";
    const dirLabel =
      s.direction === "employee_to_ge"
        ? `${employeeName(s)} pays Company`
        : s.direction === "ge_to_employee"
          ? `Company pays ${employeeName(s)}`
          : "no money movement";
    const ok = await confirm({
      title: "Settle this record?",
      description: `₹${(s.settlementAmount || 0).toLocaleString("en-IN")} — ${dirLabel}. This becomes permanent and immutable; the brand slip amount can never be edited afterwards.`,
      confirmText: "Settle",
      variant: "warning",
    });
    if (!ok) return;

    try {
      await salarySettlementService.markSettled(id);
      toast({ title: tr("Success"), description: tr("Settlement marked as settled") });
      await loadData();
    } catch (error: any) {
      toast({
        title: tr("Error"),
        description: error?.message || "Failed to mark settled",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (s: SalarySettlementRecord) => {
    const id = s._id || s.id || "";
    const isSettled = s.status === "settled";
    const ok = await confirm({
      title: isSettled ? "Delete a SETTLED record?" : "Delete this record?",
      description: isSettled
        ? `This permanently removes a finalized settlement of ₹${(s.settlementAmount || 0).toLocaleString("en-IN")} for ${employeeName(s)} from the ledger. Only do this to correct a data-entry mistake.`
        : `Removes the pending settlement for ${employeeName(s)}. You can re-add them via "Add to Settlement" anytime.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await salarySettlementService.remove(id, isSettled);
      toast({ title: tr("Deleted"), description: tr("Settlement record removed") });
      await loadData();
    } catch (error: any) {
      toast({
        title: tr("Error"),
        description: error?.message || "Failed to delete record",
        variant: "destructive",
      });
    }
  };

  const handleExportExcel = () => {
    if (!visibleSettlements.length) {
      toast({ title: tr("Error"), description: tr("No data to export"), variant: "destructive" });
      return;
    }

    try {
      const sheetData = visibleSettlements.map((s, idx) => ({
        "S.No": idx + 1,
        Employee: employeeName(s),
        Company: companyName(s.managingCompanyId),
        Month: s.month,
        Year: s.year,
        "Decided Salary": s.decidedSalary,
        Target: s.targetAmount || "—",
        "Achieved Revenue": s.achievedRevenue || "—",
        "Est. Actual": s.computedActualSalary || "—",
        "Brand Slip": s.brandSlipAmount || "—",
        Variance: s.variance || "—",
        Direction: s.direction === "employee_to_ge" ? "Company Incoming" : s.direction === "ge_to_employee" ? "Company Outgoing" : "None",
        "Settlement Amount": s.settlementAmount || 0,
        Status: s.status,
      }));

      const ws = XLSX.utils.json_to_sheet(sheetData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Settlements");
      const colWidths = Object.keys(sheetData[0]).map((key) => ({
        wch: Math.max(key.length, ...sheetData.map((r: any) => String(r[key] ?? "").length)) + 2,
      }));
      ws["!cols"] = colWidths;
      XLSX.writeFile(wb, `Salary_Settlements_${month}_${year}.xlsx`);
    } catch (error) {
      toast({ title: tr("Error"), description: tr("Export failed"), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold">{tr("Salary Settlement Ledger")}</h1>
          <p className="text-sm text-muted-foreground">{tr("Track employee↔Company salary settlements")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setIsAddOpen(true)} className="rounded-md gradient-primary text-white border-0 shadow-sm hover:opacity-95 font-medium text-xs h-9 px-4 flex items-center gap-2">
            <Plus className="h-4 w-4" /> {tr("Add to Settlement")}
          </Button>
          <Button onClick={handleExportExcel} variant="outline" className="rounded-md h-9 px-4 font-medium border-slate-200 bg-white shadow-sm hover:bg-primary/5 hover:border-primary/40 hover:text-primary transition-all flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4" /> {tr("Export Excel")}
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-0 bg-gradient-to-br from-blue-50 to-indigo-50 shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">
                  {tr("Employee → Company Incoming")}
                </p>
                <p className="text-3xl font-bold text-blue-700">
                  ₹{summary.totalEmployeeToGE.toLocaleString("en-IN")}
                </p>
              </div>
              <ArrowUp className="h-6 w-6 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 bg-gradient-to-br from-emerald-50 to-teal-50 shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">
                  {tr("Company → Employee Outgoing")}
                </p>
                <p className="text-3xl font-bold text-emerald-700">
                  ₹{summary.totalGEToEmployee.toLocaleString("en-IN")}
                </p>
              </div>
              <ArrowDown className="h-6 w-6 text-emerald-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 bg-gradient-to-br from-slate-50 to-gray-50 shadow-sm">
          <CardContent className="pt-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">
                  {tr("Net Settlement")}
                </p>
                <p className={cn(
                  "text-3xl font-bold",
                  summary.net > 0 ? "text-blue-700" : summary.net < 0 ? "text-emerald-700" : "text-slate-600"
                )}>
                  ₹{summary.net.toLocaleString("en-IN")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="py-4 border-b">
          <CardTitle className="text-base">{tr("Filters")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div>
              <label className="text-xs font-bold text-muted-foreground block mb-1">{tr("Month")}</label>
              <Input
                type="number"
                min="1"
                max="12"
                value={month}
                onChange={(e) => setMonth(String(Number(e.target.value)).padStart(2, "0"))}
                className="h-9 text-sm rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground block mb-1">{tr("Year")}</label>
              <Input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="h-9 text-sm rounded-lg"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground block mb-1">{tr("Company")}</label>
              <Select value={managingCompanyId} onValueChange={setManagingCompanyId}>
                <SelectTrigger className="h-9 text-sm rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr("All Companies")}</SelectItem>
                  {companies.map((c) => (
                    <SelectItem key={c._id || c.id} value={c._id || c.id || ""}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground block mb-1">{tr("Status")}</label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="h-9 text-sm rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr("All Status")}</SelectItem>
                  <SelectItem value="pending_slip">{tr("Pending Slip")}</SelectItem>
                  <SelectItem value="pending_settlement">{tr("Pending Settlement")}</SelectItem>
                  <SelectItem value="settled">{tr("Settled")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-bold text-muted-foreground block mb-1">{tr("Direction")}</label>
              <Select value={direction} onValueChange={setDirection}>
                <SelectTrigger className="h-9 text-sm rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tr("All Directions")}</SelectItem>
                  <SelectItem value="employee_to_ge">{tr("Employee → Company")}</SelectItem>
                  <SelectItem value="ge_to_employee">{tr("Company → Employee")}</SelectItem>
                  <SelectItem value="none">{tr("None")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <TableContainer>
        <CardHeader className="py-4 border-b">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">{tr("Settlements (")}{visibleSettlements.length})</CardTitle>
            <RuleFilter moduleKey="hrms-salary-settlements" fields={SETTLEMENT_FIELDS} value={rf} onChange={setRf} />
          </div>
        </CardHeader>
        <div>
          {isLoading ? (
            <div className="divide-y">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-none" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">{tr("Employee")}</TableHead>
                  <TableHead className="text-left">{tr("Company")}</TableHead>
                  <TableHead className="text-right">{tr("Decided")}</TableHead>
                  <TableHead className="text-right">{tr("Est.")}</TableHead>
                  <TableHead className="text-right">{tr("Brand Slip")}</TableHead>
                  <TableHead className="text-right">{tr("Settlement")}</TableHead>
                  <TableHead className="text-center">{tr("Direction")}</TableHead>
                  <TableHead className="text-center">{tr("Status")}</TableHead>
                  <TableHead className={STICKY_ACTION_HEAD}>{tr("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleSettlements.length === 0 && (
                  <TableEmpty colSpan={9}>
                    {tr("No settlements found. Click \"Add to Settlement\" to calculate one for an employee.")}
                  </TableEmpty>
                )}
                {visibleSettlements.map((s) => {
                  const isSettled = s.status === "settled";
                  const recordId = s._id || s.id || "";
                  return (
                    <TableRow key={recordId}>
                      <TableCell><span className="font-medium">{employeeName(s)}</span></TableCell>
                      <TableCell className="text-muted-foreground">
                        {companyName(s.managingCompanyId)}
                      </TableCell>
                      <TableCell className="text-right font-semibold">₹{s.decidedSalary.toLocaleString("en-IN")}</TableCell>
                      <TableCell className="text-right">
                        {s.flags?.noTargetSet ? (
                          <span className="text-amber-600 font-semibold">{tr("No target")}</span>
                        ) : (
                          s.computedActualSalary ? `₹${s.computedActualSalary.toLocaleString("en-IN")}` : "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {isSettled ? (
                          <span className="font-semibold">
                            {s.brandSlipAmount ? `₹${s.brandSlipAmount.toLocaleString("en-IN")}` : "—"}
                          </span>
                        ) : editingId === recordId ? (
                          <Input
                            type="number"
                            value={editValue ?? ""}
                            onChange={(e) => setEditValue(Number(e.target.value) || null)}
                            className="h-7 text-xs w-24"
                            autoFocus
                          />
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingId(recordId);
                              setEditValue(s.brandSlipAmount ?? null);
                            }}
                            className="text-xs h-6"
                          >
                            {s.brandSlipAmount ? `₹${s.brandSlipAmount.toLocaleString("en-IN")}` : "Enter"}
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {s.settlementAmount ? `₹${s.settlementAmount.toLocaleString("en-IN")}` : "—"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={
                            s.direction === "employee_to_ge"
                              ? "default"
                              : s.direction === "ge_to_employee"
                                ? "secondary"
                                : "outline"
                          }
                          className={
                            s.direction === "employee_to_ge"
                              ? "bg-blue-100 text-blue-700"
                              : s.direction === "ge_to_employee"
                                ? "bg-emerald-100 text-emerald-700"
                                : ""
                          }
                        >
                          {s.direction === "employee_to_ge"
                            ? "↑ Company"
                            : s.direction === "ge_to_employee"
                              ? "↓ Emp"
                              : "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant={
                            isSettled
                              ? "default"
                              : s.status === "pending_settlement"
                                ? "secondary"
                                : "outline"
                          }
                          className={
                            isSettled
                              ? "bg-emerald-100 text-emerald-700"
                              : s.status === "pending_settlement"
                                ? "bg-amber-100 text-amber-700"
                                : ""
                          }
                        >
                          {isSettled
                            ? "Settled"
                            : s.status === "pending_settlement"
                              ? "Pending"
                              : "Slip?"}
                        </Badge>
                      </TableCell>
                      <TableCell className={`${STICKY_ACTION_CELL} space-x-1`}>
                        {editingId === recordId ? (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                if (editValue !== null) {
                                  handleSetBrandSlipAmount(recordId, editValue);
                                }
                                setEditingId(null);
                              }}
                              disabled={isSaving || editValue === null}
                              className="h-7 text-xs"
                            >
                              {tr("Save")}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingId(null)}
                              className="h-7 text-xs text-slate-400"
                            >
                              {tr("Cancel")}
                            </Button>
                          </>
                        ) : (
                          <>
                            {!isSettled && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleMarkSettled(s)}
                                disabled={s.brandSlipAmount === null || s.brandSlipAmount === undefined}
                                className="h-7 text-xs text-emerald-600"
                              >
                                {tr("Settle")}
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleDelete(s)}
                              title={isSettled ? "Delete settled record (admin correction)" : "Delete record"}
                              className="h-7 w-7 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </TableContainer>

      {/* Add to Settlement Dialog */}
      <Dialog open={isAddOpen} onOpenChange={(open) => (open ? setIsAddOpen(true) : closeAddDialog())}>
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("Add to Settlement")}</DialogTitle>
            <DialogDescription>
              {tr("Calculate a settlement estimate for")} {month}/{year}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase mb-2 block">
                <span className="text-red-500 mr-1">*</span>{tr("Employee (branch-managed only)")}
              </label>
              <Select value={addEmployeeId} onValueChange={setAddEmployeeId}>
                <SelectTrigger className="h-10 rounded-lg">
                  <SelectValue placeholder={tr("Select employee")} />
                </SelectTrigger>
                <SelectContent>
                  {eligibleEmployees.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-muted-foreground">
                      {tr("No eligible employees for this period — assign \"Branch Managed\" + a Managing Company on the staff form first.")}
                    </div>
                  ) : (
                    eligibleEmployees.map((e: any) => (
                      <SelectItem key={e._id || e.id} value={String(e._id || e.id)}>
                        {e.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 rounded-lg"
                onClick={closeAddDialog}
                disabled={isCalculating}
              >
                {tr("Cancel")}
              </Button>
              <Button
                className="flex-1 rounded-lg"
                onClick={handleAddToSettlement}
                disabled={isCalculating || !addEmployeeId}
              >
                {isCalculating ? "Calculating..." : "Calculate"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SalarySettlementLedgerPage;
