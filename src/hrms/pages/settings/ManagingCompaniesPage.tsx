import React, { useEffect, useState } from "react";
import { CardHeader, CardTitle } from "@/hrms/components/ui/card";
import { Button } from "@/hrms/components/ui/button";
import { Input } from "@/hrms/components/ui/input";
import { Badge } from "@/hrms/components/ui/badge";
import { Skeleton } from "@/hrms/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableEmpty, TableHead, TableHeader, TableRow, STICKY_ACTION_HEAD, STICKY_ACTION_CELL } from "@/hrms/components/ui/table";
import { Plus, Edit2, Power } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/hrms/components/ui/dialog";
import { managingCompanyService, type ManagingCompany } from "@/hrms/services/managingCompanyService";
import { toast } from "@/hrms/components/ui/use-toast";
import { useConfirm } from "@/hrms/contexts/ConfirmContext";
import { cn } from "@/hrms/lib/utils";
import { tr } from "@/lib/i18nText";
import { RuleFilter, useRuleFilter, type FilterField } from "@/components/ui/rule-filter";
import { applyRuleFilter } from "@/lib/ruleFilterLocal";

const COMPANY_FILTER_FIELDS: FilterField[] = [
  { key: "name", label: "Name", type: "text" },
  { key: "status", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }], get: (c) => (c.active ? "active" : "inactive") },
  { key: "createdAt", label: "Created", type: "date" },
  { key: "updatedAt", label: "Updated", type: "date" },
  { key: "preset_active", label: "Active", type: "preset", test: (c) => !!c.active },
  { key: "preset_inactive", label: "Inactive", type: "preset", test: (c) => !c.active },
];

const ManagingCompaniesPage = () => {
  const confirm = useConfirm();
  const [companies, setCompanies] = useState<ManagingCompany[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: "", active: true });
  const [isSaving, setIsSaving] = useState(false);
  const [rf, setRf] = useRuleFilter("hrms-managing-companies");
  const visibleCompanies = applyRuleFilter(companies, rf, COMPANY_FILTER_FIELDS);

  useEffect(() => {
    loadCompanies();
  }, []);

  const loadCompanies = async () => {
    setIsLoading(true);
    try {
      const data = await managingCompanyService.list();
      setCompanies(data);
    } catch (error) {
      toast({ title: tr("Error"), description: tr("Failed to load companies"), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenDialog = (company?: ManagingCompany) => {
    if (company) {
      setEditingId(company._id || company.id || null);
      setFormData({ name: company.name, active: company.active });
    } else {
      setEditingId(null);
      setFormData({ name: "", active: true });
    }
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      toast({ title: tr("Error"), description: tr("Company name is required"), variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      if (editingId) {
        await managingCompanyService.update(editingId, formData);
        toast({ title: tr("Success"), description: tr("Company updated") });
      } else {
        await managingCompanyService.create(formData);
        toast({ title: tr("Success"), description: tr("Company created") });
      }
      setIsDialogOpen(false);
      await loadCompanies();
    } catch (error: any) {
      toast({
        title: tr("Error"),
        description: error?.message || "Operation failed",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeactivate = async (id: string) => {
    const ok = await confirm({
      title: "Deactivate this company?",
      description:
        "It will no longer be selectable for new employees. Existing assignments and settlement history are unaffected.",
      confirmText: "Deactivate",
      variant: "warning",
    });
    if (!ok) return;

    try {
      await managingCompanyService.deactivate(id);
      toast({ title: tr("Success"), description: tr("Company deactivated") });
      await loadCompanies();
    } catch (error: any) {
      toast({ title: tr("Error"), description: error?.message || "Failed to deactivate", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{tr("Managing Companies")}</h1>
          <p className="text-sm text-muted-foreground">{tr("Configure external companies (LG, Samsung, etc.)")}</p>
        </div>
        <Button onClick={() => handleOpenDialog()} className="gap-2">
          <Plus className="h-4 w-4" /> {tr("Add Company")}
        </Button>
      </div>

      <TableContainer>
        <CardHeader className="py-4 border-b flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">{tr("Companies List")}</CardTitle>
          <RuleFilter moduleKey="hrms-managing-companies" fields={COMPANY_FILTER_FIELDS} value={rf} onChange={setRf} />
        </CardHeader>
        <div>
          {isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded" />
              ))}
            </div>
          ) : (
            <div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-left">{tr("Name")}</TableHead>
                    <TableHead className="text-left">{tr("Status")}</TableHead>
                    <TableHead className={STICKY_ACTION_HEAD}>{tr("Actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleCompanies.length === 0 && <TableEmpty colSpan={3}>{companies.length === 0 ? tr("No companies yet") : tr("No companies match this filter")}</TableEmpty>}
                  {visibleCompanies.map((company) => (
                    <TableRow key={company._id || company.id}>
                      <TableCell><span className="font-medium">{company.name}</span></TableCell>
                      <TableCell>
                        <Badge
                          variant={company.active ? "default" : "secondary"}
                          className={company.active ? "bg-emerald-100 text-emerald-700" : ""}
                        >
                          {company.active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className={`${STICKY_ACTION_CELL} space-x-2`}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenDialog(company)}
                          className="gap-1"
                        >
                          <Edit2 className="h-3.5 w-3.5" /> {tr("Edit")}
                        </Button>
                        {company.active && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleDeactivate(company._id || company.id || "")
                            }
                            className="gap-1 text-amber-600 hover:bg-amber-50"
                          >
                            <Power className="h-3.5 w-3.5" /> {tr("Deactivate")}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </TableContainer>

      {/* Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Company" : "Add Company"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase mb-2 block">
                {tr("Company Name")}
              </label>
              <Input
                placeholder={tr("e.g. LG, Samsung")}
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 rounded-lg"
                onClick={() => setIsDialogOpen(false)}
                disabled={isSaving}
              >
                {tr("Cancel")}
              </Button>
              <Button
                className="flex-1 rounded-lg"
                onClick={handleSave}
                disabled={isSaving}
              >
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ManagingCompaniesPage;
