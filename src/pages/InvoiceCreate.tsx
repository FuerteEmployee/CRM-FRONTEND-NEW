import { useState, useMemo, useEffect, useRef } from "react";
import { customerDetails, formatCustomerAddress } from "@/lib/customerAutofill";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { usePermissions } from "@/hooks/usePermissions";
import { isTrinetraPilotUser } from "@/lib/trinetraPilot";
import { canAccessBankDetails } from "@/lib/bankDetailsAccess";
import { isEkagraUser } from "@/lib/ekagraTenant";
import { EKAGRA_COMPANY_INFO } from "@/lib/ekagraTaxInvoice";
import { 
  ChevronLeft, 
  HelpCircle, 
  Tag as TagIcon, 
  CreditCard, 
  Globe, 
  User, 
  RefreshCw, 
  Percent,
  Plus,
  Edit2,
  Settings,
  Check,
  Trash2,
  X,
  AlertCircle,
  ChevronDown
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customerService } from "@/api/services/customer.service";
import { projectService } from "@/api/services/project.service";
import { staffService } from "@/api/services/staff.service";
import { financeService } from "@/api/services/finance.service";
import { salesService } from "@/api/services/sales.service";
import { itemService } from "@/api/services/item.service";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { TagInput } from "@/components/shared/TagInput";
import { ItemSelect, gstRateFromItem, type ItemRecord } from "@/components/ItemSelect";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { TableContainer, Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { useCurrency } from "@/context/CurrencyContext";
import { useSettings } from "@/context/SettingsContext";
import { parseInvoiceProfiles, pickInvoiceProfile, pickGstin, profileGstins, profileQrHtml } from "@/lib/invoiceProfiles";
import { hrmsbranchService } from "@/hrms/services/hrmsbranchService";
import { tr } from "@/lib/i18nText";

export default function InvoiceCreate() {
  const { clientId, id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { symbol } = useCurrency();

  const { data: invoice } = useQuery({
    queryKey: ["invoice", id],
    queryFn: () => salesService.getInvoiceById(id!),
    enabled: isEdit
  });

  // New invoice: number, due date, client note and terms come from Setup >
  // Settings > Invoices (GET /invoices/next-number). The number stays
  // editable; while untouched the server assigns the next free one on save.
  const [autoNumber, setAutoNumber] = useState(!isEdit);
  const [dueTouched, setDueTouched] = useState(false);
  const { data: invoiceDefaults } = useQuery({
    queryKey: ["invoice-next-number"],
    queryFn: () => salesService.getNextInvoiceNumber(),
    enabled: !isEdit,
    staleTime: 0,
  });

  const [formData, setFormData] = useState({
    client: clientId || "",
    project: "",
    number: "",
    date: new Date().toISOString().split('T')[0],
    // Empty until Setup > Settings > Invoices "Invoice due after (days)" (> 0) fills it, or the user picks one.
    duedate: "",
    tags: [] as string[],
    allowed_payment_modes: [] as string[],
    currency: "",
    sale_agent: "",
    adminnote: "",
    client_note: "",
    terms: "",
    document_type: "",
    voucherType: "",
    partyAddress: "",
    shipToAddress: "",
    partyGroup: "",
    termsOfPayment: "",
    gstin: "",
    vat: "",
    salesPerson: "",
    branch: "",
    bank_detail: "",
    invoice_profile: "",
    invoice_gstin: "",
  });

  const [status, setStatus] = useState("unpaid");
  const [amountPaid, setAmountPaid] = useState<number | "">("");
  // Amount to record as a payment once the new invoice is saved.
  const initialPaymentRef = useRef(0);
  // Save & Send: after saving, open the invoice with the "Send Invoice to Email" window.
  const sendAfterSaveRef = useRef(false);
  // Set synchronously on the first click, so a double click cannot save twice.
  // Stays set after a successful save: this page has made its invoice.
  const savingRef = useRef(false);
  const queryClient = useQueryClient();
  // One id for this open form; the server makes one invoice per id even if
  // the same form is sent again.
  const requestIdRef = useRef(
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  // Settings defaults (note, terms) are filled once; a later refetch must not
  // bring back text the user removed.
  const defaultsAppliedRef = useRef(false);

  const { data: payments = [] } = useQuery({
    queryKey: ["invoice-payments", id],
    queryFn: () => salesService.getPaymentsByInvoice(id!).then((res: any) => res.data || res),
    enabled: isEdit
  });


  const [items, setItems] = useState<any[]>([]);
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [newItem, setNewItem] = useState({
    description: "",
    long_description: "",
    qty: 1,
    rate: 0,
    tax: "",
    unit: "",
    itemGroup: "",
    itemHSN: "",
    itemBatch: "",
    gstPercentage: 0,
    freight_charge: 0,
    freight_percent: 0,
    amount: 0
  });
  const [discountValue, setDiscountValue] = useState(0);
  const [discountType, setDiscountType] = useState("percent");
  const [adjustmentValue, setAdjustmentValue] = useState(0);

  // Seed the invoice from a project's "Invoice Project" action (navigate state), once on mount.
  useEffect(() => {
    if (isEdit) return;
    const state = location.state as { projectId?: string; seedItems?: any[] } | null;
    if (!state?.projectId) return;
    setFormData(p => ({ ...p, project: state.projectId! }));
    if (state.seedItems?.length) {
      setItems(state.seedItems.map((it: any) => ({ ...it, id: Math.random().toString(36).substr(2, 9) })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { user, isModuleEnabled } = usePermissions();
  const isPilot = isTrinetraPilotUser(user?.email);
  const canUseBankDetails = canAccessBankDetails(user?.email);
  // The intra/inter-state (CGST+SGST vs IGST) check compares the buyer's state
  // to the SELLING company's own state — Gujarat for the original pilot
  // tenant, Bihar for Ekagra. Hardcoding one state for everyone silently
  // mis-classified every Ekagra invoice.
  const homeStateName = isEkagraUser(user?.email) ? EKAGRA_COMPANY_INFO.state.toLowerCase() : "gujarat";

  const { data: bankDetailsList = [] } = useQuery<any[]>({
    queryKey: ["bank-details"],
    queryFn: () => financeService.getBankDetails().then((res: any) => res.data || res),
    enabled: canUseBankDetails,
  });
  const activeBankDetailsList = bankDetailsList.filter((b: any) => b.active !== false);
  // Branch is sourced from the HRMS module — only show/fetch it when the
  // tenant's plan actually includes HRMS, even for a pilot-flagged user.
  const canUseBranch = isPilot && isModuleEnabled("hrms");

  const { data: branchesRaw = [] } = useQuery({
    queryKey: ["hrms-branches-list"],
    queryFn: () => hrmsbranchService.getAll().then((r) => r.data || []),
    enabled: canUseBranch,
    staleTime: 5 * 60 * 1000,
  });
  const branches: { _id: string; name: string }[] = branchesRaw;

  const { data: customers = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: () => customerService.getAll().then((res: any) => res.data || res)
  });

  // A customer's branch name (customers store it as a name, an id or a populated object).
  const customerBranchName = (c: any): string => {
    if (!c?.branch) return "";
    if (typeof c.branch === "object" && c.branch.name) return c.branch.name;
    const id = typeof c.branch === "object" ? (c.branch._id || c.branch.id) : c.branch;
    return branches.find((b: any) => String(b._id) === String(id))?.name || (typeof c.branch === "string" ? c.branch : "");
  };
  const inBranch = (c: any, branch: string) =>
    !!branch && customerBranchName(c).toLowerCase().trim() === branch.toLowerCase().trim();

  const filteredCustomers = useMemo(() => {
    if (!canUseBranch) return customers;
    if (!formData.branch) return [];
    // On edit, keep the invoice's own customer in the list even if it has no / another branch.
    return customers.filter((c: any) => inBranch(c, formData.branch) || (isEdit && String(c._id) === String(formData.client)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customers, formData.branch, formData.client, canUseBranch, branches, isEdit]);

  // Older invoices were saved without a branch: fill it in from the customer's branch,
  // so "Please select a branch." does not block saving (and Save & Send).
  useEffect(() => {
    if (!isEdit || !canUseBranch || formData.branch || !formData.client || !customers.length) return;
    const name = customerBranchName(customers.find((c: any) => String(c._id) === String(formData.client)));
    if (name) setFormData((p) => (p.branch ? p : { ...p, branch: name }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, canUseBranch, formData.branch, formData.client, customers, branches]);

  const { data: customer } = useQuery({
    queryKey: ["customer", formData.client],
    queryFn: () => customerService.getById(formData.client).then((res: any) => res.data || res),
    enabled: !!formData.client
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects", formData.client],
    queryFn: () => projectService.getAll({ clientid: formData.client }).then((res: any) => res.data || res),
    enabled: !!formData.client
  });

  const { data: staff = [] } = useQuery({
    queryKey: ["staff"],
    queryFn: () => staffService.getAll().then((res: any) => res.data || res)
  });

  const { data: currencies = [] } = useQuery({
    queryKey: ["currencies"],
    queryFn: () => financeService.getCurrencies().then((res: any) => res.data || res),
    staleTime: 5 * 60 * 1000,
  });

  // Picking a customer fills its GSTIN, VAT, billing address, currency and
  // sales person (lib/customerAutofill.ts) — all still editable. When editing
  // a saved invoice, only fields that are still empty are filled; what was
  // saved is never overwritten.
  const autofilledFor = useRef<string>("");
  useEffect(() => {
    if (!formData.client || autofilledFor.current === formData.client) return;
    if (!customer || String((customer as any)._id) !== formData.client) return;
    if (isEdit && !(invoice as any)?._id) return; // wait for the saved invoice first
    autofilledFor.current = formData.client;

    const keepSaved = isEdit && String(invoice?.client?._id || invoice?.client || "") === formData.client;
    const d = customerDetails(customer);
    const knownCurrency = currencies.some((c: any) => c.name === d.currency) ? d.currency : "";
    // New pick: take the customer's value. Saved invoice: keep what's there.
    const pick = (current: string, value: string) => (keepSaved ? current || value : value);
    const pickIfAny = (current: string, value: string) => (value ? pick(current, value) : current);

    setFormData((p) => ({
      ...p,
      gstin: pick(p.gstin, d.gstNumber),
      vat: pick(p.vat, d.vat),
      partyAddress: pick(p.partyAddress, d.billingText),
      shipToAddress: pick(p.shipToAddress, formatCustomerAddress(customer, "shipping")),
      currency: pickIfAny(p.currency, knownCurrency),
      sale_agent: pickIfAny(p.sale_agent, d.salesPerson.id),
      salesPerson: pickIfAny(p.salesPerson, d.salesPerson.name),
    }));
  }, [customer, formData.client, isEdit, invoice, currencies]);

  const activeCurrency = currencies.find((c: any) => c.name === formData.currency) || currencies.find((c: any) => c.isdefault) || null;
  const activeSymbol = activeCurrency?.symbol ?? symbol;
  const formatDocAmount = (value: number, fractionDigits = 2): string => {
    const placement = activeCurrency?.placement ?? "before";
    const decimalSeparator = activeCurrency?.decimal_separator ?? ".";
    const thousandSeparator = activeCurrency?.thousand_separator ?? ",";
    const parts = Math.abs(value || 0).toFixed(fractionDigits).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator);
    const formatted = parts.join(decimalSeparator);
    const signed = (value || 0) < 0 ? `-${formatted}` : formatted;
    return placement === "before" ? `${activeSymbol}${signed}` : `${signed}${activeSymbol}`;
  };

  const { data: paymentModes = [] } = useQuery({
    queryKey: ["payment-modes"],
    queryFn: () => financeService.getPaymentModes().then((res: any) => res.data || res)
  });

  const { data: availableItems = [] } = useQuery({
    queryKey: ["items"],
    queryFn: () => itemService.getAll().then((res: any) => res.data || res)
  });

  const { data: taxes = [], isFetched: taxesFetched } = useQuery({
    queryKey: ["taxes"],
    queryFn: () => financeService.getTaxes().then((res: any) => res.data || res)
  });

  // ── Setup > Settings defaults for a NEW invoice ──
  const { getSetting } = useSettings();
  const invoiceProfiles = useMemo(() => parseInvoiceProfiles(getSetting("invoiceProfiles", "")), [getSetting]);
  // Only the profile names are offered; an invoice without one shows (and prints with) the default.
  const selectedInvoiceProfile = pickInvoiceProfile(invoiceProfiles, formData.invoice_profile);
  const selectedProfileGstins = profileGstins(selectedInvoiceProfile);
  const settingOn = (v: any) => v === true || v === 1 || v === "1" || v === "true";
  // Default Tax is stored as a tax id (or, from older settings, a percentage).
  const defaultTaxId = (() => {
    const v = String(getSetting("defaultTax", "none") ?? "none");
    if (!v || v === "none") return "";
    const t = (taxes as any[]).find((x) => x._id === v) || (taxes as any[]).find((x) => String(x.taxrate) === v);
    return t?._id || "";
  })();

  useEffect(() => {
    if (isEdit || !invoiceDefaults) return;
    const first = !defaultsAppliedRef.current;
    defaultsAppliedRef.current = true;
    setFormData((p) => ({
      ...p,
      number: autoNumber ? invoiceDefaults.number : p.number,
      client_note: first ? p.client_note || invoiceDefaults.clientNote || "" : p.client_note,
      terms: first ? p.terms || invoiceDefaults.terms || "" : p.terms,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceDefaults, isEdit]);

  // Due date = invoice date + "Invoice due after (days)", until changed by hand.
  useEffect(() => {
    if (isEdit || dueTouched || !invoiceDefaults || !formData.date) return;
    // 0 days = no automatic due date.
    if (!(Number(invoiceDefaults.dueAfter) > 0)) return;
    const d = new Date(formData.date);
    if (isNaN(d.getTime())) return;
    d.setDate(d.getDate() + Number(invoiceDefaults.dueAfter || 0));
    setFormData((p) => ({ ...p, duedate: d.toISOString().split("T")[0] }));
  }, [formData.date, invoiceDefaults, isEdit, dueTouched]);

  // "Automatically assign logged in staff as sale agent".
  useEffect(() => {
    if (isEdit || !user?._id || !settingOn(getSetting("autoAssignStaff", false))) return;
    setFormData((p) => (p.sale_agent ? p : { ...p, sale_agent: String(user._id) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, user?._id]);

  // Default Tax preselected on the next item row.
  useEffect(() => {
    if (isEdit || !defaultTaxId) return;
    setNewItem((p) => (p.tax ? p : { ...p, tax: defaultTaxId }));
  }, [defaultTaxId, isEdit]);

  useEffect(() => {
    // apiClient.get() swallows non-auth HTTP errors and resolves with `[]`
    // instead of throwing (see api/client.js) — so a deleted/invalid invoice
    // id 404s but still lands here as a truthy empty array, not undefined.
    // Guard on a real invoice object (has an _id) rather than just truthiness.
    if (isEdit && invoice && !(invoice as any)._id) {
      toast({ title: tr("Invoice not found"), description: tr("This invoice may have been deleted."), variant: "destructive" });
      navigate("/admin/invoices");
      return;
    }
    if (invoice && (invoice as any)._id && taxesFetched) {
      setFormData({
        client: (invoice.client?._id || invoice.client || "").toString(),
        project: (invoice.project?._id || invoice.project || "").toString(),
        number: invoice.number,
        date: invoice.date && !isNaN(new Date(invoice.date).getTime())
          ? new Date(invoice.date).toISOString().split('T')[0]
          : new Date().toISOString().split('T')[0],
        duedate: invoice.duedate && !isNaN(new Date(invoice.duedate).getTime())
          ? new Date(invoice.duedate).toISOString().split('T')[0]
          : "",
        tags: invoice.tags || [],
        allowed_payment_modes: invoice.allowed_payment_modes || [],
        currency: invoice.currency || "",
        sale_agent: (invoice.created_by?._id || invoice.created_by || "").toString(),
        adminnote: invoice.adminnote || "",
        client_note: invoice.notes || "",
        terms: invoice.terms || "",
        document_type: invoice.document_type || "",
        voucherType: invoice.voucherType || "",
        partyAddress: invoice.partyAddress || "",
        shipToAddress: (invoice as any).shipToAddress || "",
        partyGroup: invoice.partyGroup || "",
        termsOfPayment: invoice.termsOfPayment || "",
        gstin: invoice.gstin || "",
        vat: invoice.vat || "",
        salesPerson: invoice.salesPerson || "",
        branch: typeof invoice.branch === "object" ? (invoice.branch?.name || "") : (invoice.branch || ""),
        bank_detail: (invoice.bank_detail?._id || invoice.bank_detail || "").toString(),
        invoice_profile: invoice.invoice_profile || "",
        invoice_gstin: invoice.invoice_gstin || "",
      });

      if (invoice.status) {
        setStatus(invoice.status);
      }
      
      const totalPaid = payments.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);
      setAmountPaid(totalPaid || "");

      setItems((invoice.items || []).map((item: any) => ({
        ...item,
        id: Math.random().toString(36).substr(2, 9),
        // Match by rate AND name, so two taxes with the same rate map back correctly.
        tax: (taxes.find(t => t.taxrate === item.tax && t.name === item.tax_name) || taxes.find(t => t.taxrate === item.tax))?._id || "",
        itemGroup: item.itemGroup || "",
        itemHSN: item.itemHSN || "",
        itemBatch: item.itemBatch || "",
        gstPercentage: item.gstPercentage || 0,
        unit: item.unit || "",
        freight_charge: item.freight_charge || 0,
        amount: item.amount ?? ((item.qty * item.rate) || 0)
      })));
      
      if (invoice.discount_type === "fixed") {
        setDiscountType("fixed");
        setDiscountValue(invoice.discount_fixed || 0);
      } else {
        setDiscountType("percent");
        setDiscountValue(invoice.discount_type === "no_discount" ? 0 : invoice.discount_percent || 0);
      }
      setAdjustmentValue(invoice.adjustment || 0);
    }
  }, [invoice, taxes, taxesFetched, payments, isEdit, navigate, toast]);

  // Same rule as the server (InvoiceService.calculateTotals): the invoice's
  // GSTIN (else the customer's) state code, else the customer's state, else a
  // state found in the address, compared with the seller's home state. With
  // nothing to go on it is IGST, as the server saves it.
  const isIntraState = () => {
    if (!customer) return false;
    const homeCode = isEkagraUser(user?.email) ? "10" : "24";
    const gstin = (formData.gstin || customer.gst_number || "").trim();
    if (/^\d{2}/.test(gstin)) {
      return gstin.substring(0, 2) === homeCode;
    }
    const state = (customer.billing_state || customer.state || "").trim().toLowerCase();
    if (state) {
      return state === homeStateName;
    }
    // detectStateFromAddress
    const address = `${customer.billing_street || ""} ${customer.address || ""}`.toLowerCase();
    const INDIAN_STATES = [
      "andhra pradesh", "arunachal pradesh", "assam", "bihar", "chhattisgarh",
      "delhi", "goa", "gujarat", "haryana", "himachal pradesh", "jammu and kashmir",
      "jharkhand", "karnataka", "kerala", "madhya pradesh", "maharashtra", "manipur",
      "meghalaya", "mizoram", "nagaland", "odisha", "punjab", "rajasthan", "sikkim",
      "tamil nadu", "telangana", "tripura", "uttar pradesh", "uttarakhand", "west bengal",
    ];
    const sorted = [...INDIAN_STATES].sort((x, y) => y.length - x.length);
    const detected = sorted.find((s) => address.includes(s)) || "";
    if (detected) {
      return detected === homeStateName;
    }
    return false;
  };

  // A picked tax wins (even "Zero"); GST % is used only when no tax is picked.
  const lineTaxRate = (item: any) => (taxes.find((t: any) => t._id === item.tax)?.taxrate ?? Number(item.gstPercentage)) || 0;

  const calculations = useMemo(() => {
    const subTotal = items.reduce((acc, item) => acc + ((Number(item.qty) || 0) * (Number(item.rate) || 0)), 0);
    const totalFreight = items.reduce((acc, item) => acc + (Number(item.freight_charge) || 0), 0);
    // % of the subtotal, or a fixed amount — never more than the subtotal.
    const discountAmount = Math.min(
      Math.max(discountType === "percent" ? (subTotal * ((Number(discountValue) || 0) / 100)) : (Number(discountValue) || 0), 0),
      subTotal
    );
    // Tax is charged on the discounted amount, not the full pre-discount subtotal.
    const discountFactor = subTotal > 0 ? 1 - discountAmount / subTotal : 1;
    // Freight is added to each line before GST — same rule as the Purchase module
    // (taxable value = rate*qty + freight, tax computed on top of that).
    const totalTax = items.reduce((acc, item) => {
      const itemTaxable = ((Number(item.qty) || 0) * (Number(item.rate) || 0)) + (Number(item.freight_charge) || 0);
      return acc + (itemTaxable * discountFactor * (lineTaxRate(item) / 100));
    }, 0);
    const total = Math.round((subTotal + totalFreight - discountAmount + totalTax + (Number(adjustmentValue) || 0)) * 100) / 100;

    return { subTotal, totalFreight, discountAmount, totalTax, total };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, discountValue, discountType, adjustmentValue, taxes]);

  // Freight is entered as a percentage of the draft row's Sub Total (qty ×
  // rate), defaulting to 0%, and always drives the stored rupee freight_charge
  // that the rest of this file (calculations, saved items) already expects.
  useEffect(() => {
    const subTotal = (Number(newItem.qty) || 0) * (Number(newItem.rate) || 0);
    const pct = Number(newItem.freight_percent) || 0;
    const calcFreight = subTotal > 0 && pct > 0 ? Math.round(subTotal * (pct / 100) * 100) / 100 : 0;
    setNewItem(p => (p.freight_charge === calcFreight ? p : { ...p, freight_charge: calcFreight }));
  }, [newItem.qty, newItem.rate, newItem.freight_percent]);

  // Bill To / Ship To boxes: text or textarea.
  const [editBillTo, setEditBillTo] = useState(false);
  const [editShipTo, setEditShipTo] = useState(false);

  // Item being edited (its id); the input row then holds its values.
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const emptyItem = () => ({
    description: "",
    long_description: "",
    qty: 1,
    rate: 0,
    tax: isEdit ? "" : defaultTaxId,
    unit: "",
    itemGroup: "",
    itemHSN: "",
    itemBatch: "",
    gstPercentage: 0,
    freight_charge: 0,
    freight_percent: 0,
    amount: 0
  });

  const startEditItem = (item: any) => {
    const sub = (Number(item.qty) || 0) * (Number(item.rate) || 0);
    const freight = Number(item.freight_charge) || 0;
    // Saved invoices keep the rupee freight only: show it back as a % of the line.
    const pct = item.freight_percent ?? (sub > 0 && freight > 0 ? Math.round((freight / sub) * 100 * 10000) / 10000 : 0);
    setNewItem({ ...emptyItem(), ...item, freight_percent: pct, freight_charge: freight });
    setEditingItemId(item.id);
  };

  const cancelEditItem = () => {
    setEditingItemId(null);
    setNewItem(emptyItem());
  };

  const addItem = () => {
    if (!String(newItem.description || "").trim()) {
      toast({ title: tr("Validation Error"), description: tr("Enter an item description first."), variant: "destructive" });
      return;
    }
    if ([newItem.qty, newItem.rate, newItem.freight_percent, newItem.gstPercentage].some((v) => Number(v) < 0)) {
      toast({ title: tr("Validation Error"), description: tr("Quantity, rate, freight and GST cannot be negative."), variant: "destructive" });
      return;
    }
    const amount = Number(newItem.qty) * Number(newItem.rate);
    if (editingItemId) {
      // Same place in the list, same id.
      setItems(items.map((i) => (i.id === editingItemId ? { ...newItem, amount, id: editingItemId } : i)));
      setEditingItemId(null);
    } else {
      setItems([...items, { ...newItem, amount, id: Date.now().toString() }]);
    }
    setNewItem(emptyItem());
    setIsAddItemModalOpen(false);
  };

  const removeItem = (id: string) => {
    if (id === editingItemId) cancelEditItem();
    setItems(items.filter(i => i.id !== id));
  };

  const mutation = useMutation({
    mutationFn: (payload: any) => isEdit ? salesService.updateInvoice(id!, payload) : salesService.createInvoice(payload),
    onSuccess: async (createdInvoice: any) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      // Record the initial payment; the server then sets Paid / Partially Paid.
      const initialPayment = initialPaymentRef.current;
      if (!isEdit && initialPayment > 0) {
        try {
          await salesService.createPayment({
            invoice: createdInvoice._id || createdInvoice.id,
            amount: initialPayment,
            date: formData.date,
            paymentmode: formData.allowed_payment_modes[0] || paymentModes[0]?.name || "Bank Transfer",
            note: "Initial payment recorded during invoice creation."
          });
        } catch (paymentErr: any) {
          console.error("Failed to record initial payment:", paymentErr);
          toast({
            title: tr("Warning"),
            description: `Invoice created, but failed to record the initial payment.${paymentErr?.response?.data?.message ? ` ${paymentErr.response.data.message}` : ""}`,
            variant: "destructive"
          });
        }
      }

      toast({ 
        title: isEdit ? "Invoice Updated Successfully!" : "Invoice Created Successfully!", 
        description: sendAfterSaveRef.current
          ? `Invoice ${formData.number} is saved. Now send it by email.`
          : `Invoice ${formData.number} has been ${isEdit ? 'updated' : 'recorded'} in the system.`,
        className: "bg-green-600 text-white font-bold rounded-2xl shadow-2xl border-none",
      });
      const savedId = createdInvoice?._id || createdInvoice?.id || id;
      if (sendAfterSaveRef.current && savedId) {
        // The server marks it "sent" once the email has actually gone out.
        navigate(`/admin/invoices?view=${savedId}&send=1`);
      } else if (clientId) {
        // Redirect back to the customer view, specifically the invoices tab
        navigate(`/admin/customers/${clientId}?tab=invoices`);
      } else {
        navigate("/admin/invoices");
      }
    },
    onError: (error: any) => {
      toast({ 
        title: isEdit ? "Error Updating Invoice" : "Error Creating Invoice", 
        description: error.response?.data?.message || "An unexpected error occurred. Please check your data.",
        variant: "destructive"
      });
    }
  });

  const handleSave = (statusArg: string) => {
    // One save at a time — a double click used to create two invoices.
    if (mutation.isPending || savingRef.current) return;
    if (canUseBranch && !formData.branch) {
      toast({
        title: tr("Validation Error"),
        description: tr("Please select a branch.")
      });
      return;
    }

    if (!formData.client) {
      toast({ 
        title: tr("Validation Error"), 
        description: tr("Please select a customer.")});
      return;
    }

    if (items.length === 0) {
      toast({ 
        title: tr("Validation Error"), 
        description: tr("Enter at least one item."), 
        variant: "destructive" 
      });
      return;
    }
    
    if (discountType === "percent" && (Number(discountValue) < 0 || Number(discountValue) > 100)) {
      toast({ title: tr("Validation Error"), description: tr("Discount must be between 0 and 100%."), variant: "destructive" });
      return;
    }
    if (discountType === "fixed" && (Number(discountValue) < 0 || Number(discountValue) > calculations.subTotal)) {
      toast({ title: tr("Validation Error"), description: tr("Discount cannot be negative or more than the subtotal."), variant: "destructive" });
      return;
    }
    if (calculations.total < 0) {
      toast({ title: tr("Validation Error"), description: tr("Invoice total cannot be negative."), variant: "destructive" });
      return;
    }
    if (formData.date && formData.duedate && formData.duedate < formData.date) {
      toast({ title: tr("Validation Error"), description: tr("Due date cannot be before the invoice date."), variant: "destructive" });
      return;
    }

    let finalStatus = status;
    let initialPayment = Number(amountPaid) || 0;

    // If the user specifically saves as draft, override status to draft
    if (statusArg === 'draft') {
      finalStatus = 'draft';
      initialPayment = 0;
    } else if (statusArg === 'sent_later' && !isEdit && status === 'unpaid') {
      finalStatus = statusArg;
    } else if (statusArg === 'recorded') {
      // Save & Record Payment: pay the full total unless an amount was typed.
      if (initialPayment <= 0) initialPayment = calculations.total;
    }
    if (!isEdit && initialPayment > calculations.total + 0.005) {
      toast({ title: tr("Validation Error"), description: tr("Amount paid cannot be more than the invoice total."), variant: "destructive" });
      return;
    }
    // Paid / Partially Paid come from payments: a new invoice is saved unpaid
    // and the initial payment below sets the real status.
    if (!isEdit && ["paid", "partially_paid", "recorded"].includes(finalStatus)) finalStatus = "unpaid";
    initialPaymentRef.current = isEdit ? 0 : initialPayment;

    const payload: any = { 
      client: formData.client,
      number: formData.number,
      // Untouched number on a new invoice: the server gives the next free one.
      auto_number: !isEdit && autoNumber,
      terms: formData.terms,
      date: formData.date,
      duedate: formData.duedate,
      currency: formData.currency || currencies.find((c: any) => c.isdefault)?.name || currencies[0]?.name || "USD",
      notes: formData.client_note,
      adminnote: formData.adminnote,
      project: formData.project || undefined,
      created_by: formData.sale_agent || undefined,
      status: finalStatus,
      document_type: formData.document_type,
      voucherType: formData.voucherType,
      partyAddress: formData.partyAddress,
      shipToAddress: formData.shipToAddress,
      partyGroup: formData.partyGroup,
      termsOfPayment: formData.termsOfPayment,
      gstin: formData.gstin,
      vat: formData.vat || "",
      salesPerson: formData.salesPerson || "",
      branch: formData.branch || "",
      bank_detail: formData.bank_detail || undefined,
      invoice_profile: formData.invoice_profile || "",
      invoice_gstin: formData.invoice_gstin || "",
      items: items.map(item => ({
        description: item.description,
        long_description: item.long_description,
        qty: Number(item.qty) || 0,
        rate: Number(item.rate) || 0,
        tax: Number(taxes.find((t: any) => t._id === item.tax)?.taxrate ?? item.gstPercentage) || 0,
        tax_name: taxes.find((t: any) => t._id === item.tax)?.name || (item.gstPercentage ? `GST ${item.gstPercentage}%` : ""),
        itemGroup: item.itemGroup || "",
        itemHSN: item.itemHSN || "",
        itemBatch: item.itemBatch || "",
        unit: item.unit || "",
        gstPercentage: Number(item.gstPercentage) || 0,
        freight_charge: Number(item.freight_charge) || 0,
        amount: Math.round((Number(item.qty) || 0) * (Number(item.rate) || 0) * 100) / 100
      })),
      tags: formData.tags.map((t) => t.trim()).filter(Boolean),
      // Saved exactly as shown in the totals box; the server recalculates the totals.
      discount_type: discountType,
      discount_percent: discountType === "percent" ? Number(discountValue) || 0 : 0,
      discount_fixed: discountType === "fixed" ? Number(discountValue) || 0 : 0,
      adjustment: Number(adjustmentValue) || 0,
    };

    // Remove undefined fields to be clean
    Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);
    
    savingRef.current = true;
    sendAfterSaveRef.current = statusArg === 'sent';
    if (!isEdit) payload.client_request_id = requestIdRef.current;
    mutation.mutate(payload, { onError: () => { savingRef.current = false; } });
  };

  return (
    <DashboardLayout>
      <div className="max-w-[1200px] mx-auto space-y-6 pb-20 animate-in fade-in duration-700">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => navigate(-1)}
            className="rounded-full hover:bg-background shadow-sm border border-border/50"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">{isEdit ? 'Edit Invoice' : 'Create New Invoice'}</h1>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">{tr("Invoice Details & Configuration")}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column: Basic Info */}
          <Card className="border border-border/60 shadow-sm rounded-xl bg-background overflow-hidden">
            <CardContent className="p-4 sm:p-6 space-y-6">
              {/* Branch — pilot-only, dynamically fetched from HRMS */}
              {canUseBranch && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm font-medium text-foreground">{tr("Branch *")}</Label>
                  </div>
                  <Select
                    value={formData.branch || "none"}
                    onValueChange={(v) => {
                      const val = v === "none" ? "" : v;
                      // Only clear the customer when it does not belong to the new branch
                      // (and never on edit — the invoice keeps its customer).
                      setFormData(p => {
                        const current = customers.find((c: any) => String(c._id) === String(p.client));
                        const keep = isEdit || (current && inBranch(current, val));
                        return { ...p, branch: val, ...(keep ? {} : { client: "", project: "" }) };
                      });
                    }}
                  >
                    <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                      <SelectValue placeholder={tr("Select Branch")} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border/50 shadow-xl">
                      <SelectItem value="none">{tr("Select Branch")}</SelectItem>
                      {branches.map((b) => (
                        <SelectItem key={b._id} value={b.name}>{b.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Customer Selection */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Label className="text-sm font-medium text-foreground">{tr("Customer *")}</Label>
                </div>
                <SearchableSelect
                  placeholder={canUseBranch && !formData.branch ? "Please select a branch first..." : "Select Customer"}
                  options={filteredCustomers.map((c: any) => ({ value: c._id, label: c.company || `${c.firstname || ''} ${c.lastname || ''}`.trim() || c.email }))}
                  value={formData.client}
                  onValueChange={(val) => setFormData(p => ({ ...p, client: val, project: "" }))}
                />
              </div>

              {/* Project Selection */}
              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-foreground">{tr("Project")}</Label>
                <Select value={formData.project} onValueChange={(v) => setFormData(p => ({ ...p, project: v }))}>
                  <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                    <SelectValue placeholder={tr("Select and begin typing")} />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-border/50 shadow-xl">
                    {projects.map((proj: any) => (
                      <SelectItem key={proj._id} value={proj._id} className="rounded-lg py-2.5">
                        {proj.name}
                      </SelectItem>
                    ))}
                    {projects.length === 0 && <p className="p-3 text-xs text-muted-foreground italic text-center">{tr("No projects found")}</p>}
                  </SelectContent>
                </Select>
              </div>

              {/* Bill To / Ship To — click the pencil to type the address.
                  Bill To is the same text as "Party Address" below. */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 py-4 border-y border-border/30 border-dashed">
                <div className="space-y-3" data-testid="bill-to">
                  <button
                    type="button"
                    className="flex items-center gap-2 text-primary hover:opacity-80"
                    onClick={() => setEditBillTo((v) => !v)}
                    aria-label={tr("Edit Bill To")}
                  >
                    {editBillTo ? <Check className="h-3.5 w-3.5" /> : <Edit2 className="h-3.5 w-3.5" />}
                    <span className="text-[11px] font-black uppercase tracking-widest">{tr("Bill To")}</span>
                  </button>
                  {customer && <p className="text-xs font-bold text-foreground">{customer.company}</p>}
                  {editBillTo ? (
                    <Textarea
                      autoFocus
                      className="min-h-[90px] rounded-xl border-border/50 bg-background p-3 text-xs resize-none"
                      placeholder={tr("Bill to address...")}
                      value={formData.partyAddress}
                      onChange={(e) => setFormData((p) => ({ ...p, partyAddress: e.target.value }))}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line cursor-pointer" onClick={() => setEditBillTo(true)}>
                      {formData.partyAddress || "--\n--, --\n--, --"}
                    </p>
                  )}
                </div>
                <div className="space-y-3 sm:border-l border-border/30 sm:pl-8" data-testid="ship-to">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="flex items-center gap-2 text-primary hover:opacity-80"
                      onClick={() => setEditShipTo((v) => !v)}
                      aria-label={tr("Edit Ship To")}
                    >
                      {editShipTo ? <Check className="h-3.5 w-3.5" /> : <Edit2 className="h-3.5 w-3.5" />}
                      <span className="text-[11px] font-black uppercase tracking-widest">{tr("Ship To")}</span>
                    </button>
                    {editShipTo && (
                      <button
                        type="button"
                        className="text-[11px] font-semibold text-primary hover:underline"
                        onClick={() => setFormData((p) => ({ ...p, shipToAddress: p.partyAddress }))}
                      >
                        {tr("Same as Bill To")}
                      </button>
                    )}
                  </div>
                  {editShipTo ? (
                    <Textarea
                      autoFocus
                      className="min-h-[90px] rounded-xl border-border/50 bg-background p-3 text-xs resize-none"
                      placeholder={tr("Ship to address...")}
                      value={formData.shipToAddress}
                      onChange={(e) => setFormData((p) => ({ ...p, shipToAddress: e.target.value }))}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line cursor-pointer" onClick={() => setEditShipTo(true)}>
                      {formData.shipToAddress || "--\n--, --\n--, --"}
                    </p>
                  )}
                </div>
              </div>

              {/* Invoice Number */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Label className="text-sm font-medium text-foreground">{tr("Invoice Number *")}</Label>
                  <HelpCircle className="h-3.5 w-3.5 text-muted-foreground/50 cursor-help" />
                </div>
                <Input
                  className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-mono font-bold text-lg tracking-wider"
                  value={formData.number}
                  placeholder={!isEdit && !invoiceDefaults ? "Loading next number…" : ""}
                  onChange={(e) => {
                    setAutoNumber(false);
                    setFormData(p => ({ ...p, number: e.target.value }));
                  }}
                />
                {!isEdit && (
                  <p className="text-[11px] text-muted-foreground">
                    {autoNumber
                      ? "Next number from Setup > Settings > Invoices — the next free number is assigned when you save."
                      : "Custom number — it must not be used by another invoice."}
                  </p>
                )}
              </div>

              {/* Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm font-medium text-foreground">{tr("Invoice Date *")}</Label>
                  </div>
                  <Input 
                    type="date" 
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-bold"
                    value={formData.date}
                    onChange={(e) => setFormData(p => ({ ...p, date: e.target.value }))}
                  />
                </div>
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm font-medium text-foreground">{tr("Due Date")}</Label>
                  </div>
                  <Input 
                    type="date" 
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-bold"
                    value={formData.duedate}
                    onChange={(e) => {
                      setDueTouched(true);
                      setFormData(p => ({ ...p, duedate: e.target.value }));
                    }}
                  />
                </div>
              </div>

              {/* Voucher / Party Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-border/30 border-dashed">
                {isEkagraUser(user?.email) && (
                  <div className="space-y-2.5 sm:col-span-2">
                    <Label className="text-sm font-medium text-foreground">{tr("Document Type (Letterhead PDF)")}</Label>
                    <Select
                      value={formData.document_type || "auto"}
                      onValueChange={(v) => setFormData(p => ({ ...p, document_type: v === "auto" ? "" : v }))}
                    >
                      <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium sm:max-w-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">{tr("As per Settings")}</SelectItem>
                        <SelectItem value="invoice">{tr("Invoice")}</SelectItem>
                        <SelectItem value="proforma">{tr("Proforma Invoice")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Voucher Type")}</Label>
                  <Input
                    placeholder={tr("e.g. Sales")}
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-medium"
                    value={formData.voucherType}
                    onChange={(e) => setFormData(p => ({ ...p, voucherType: e.target.value }))}
                  />
                </div>
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("GSTIN/UIN")}</Label>
                  <Input
                    placeholder={tr("Party GSTIN")}
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-medium"
                    value={formData.gstin}
                    onChange={(e) => setFormData(p => ({ ...p, gstin: e.target.value.toUpperCase() }))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("VAT Number")}</Label>
                  <Input
                    placeholder={tr("Party VAT number")}
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-medium"
                    value={formData.vat}
                    onChange={(e) => setFormData(p => ({ ...p, vat: e.target.value }))}
                  />
                </div>
                {customer && (
                  <p className="self-end pb-3 text-[11px] text-muted-foreground">
                    {tr("GSTIN, VAT, address, currency and sales person are filled from the customer — you can change them.")}
                  </p>
                )}
              </div>
              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-foreground">{tr("Party Address")}</Label>
                <Textarea
                  className="min-h-[80px] rounded-2xl border-border/50 bg-background shadow-sm p-4 text-xs font-medium resize-none"
                  placeholder={tr("Party address...")}
                  value={formData.partyAddress}
                  onChange={(e) => setFormData(p => ({ ...p, partyAddress: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Party Group")}</Label>
                  <Input
                    placeholder={tr("Party Group")}
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-medium"
                    value={formData.partyGroup}
                    onChange={(e) => setFormData(p => ({ ...p, partyGroup: e.target.value }))}
                  />
                </div>
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Terms of Payment")}</Label>
                  <Input
                    placeholder={tr("e.g. Net 30")}
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-medium"
                    value={formData.termsOfPayment}
                    onChange={(e) => setFormData(p => ({ ...p, termsOfPayment: e.target.value }))}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right Column: Settings */}
          <Card className="border border-border/60 shadow-sm rounded-xl bg-background overflow-hidden">
            <CardContent className="p-4 sm:p-6 space-y-5">
              {/* Tags */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <TagIcon className="h-3.5 w-3.5 text-primary" />
                  <Label className="text-sm font-medium text-foreground">{tr("Tags")}</Label>
                </div>
                <TagInput
                  value={formData.tags}
                  onChange={(tags) => setFormData(p => ({ ...p, tags }))}
                  className="min-h-10 border-border/50 shadow-sm"
                />
              </div>

              {/* Payment Modes */}
              <div className="space-y-2.5">
                <Label className="text-sm font-medium text-foreground">{tr("Payment mode (for the amount paid now)")}</Label>
                <Select 
                  value={formData.allowed_payment_modes[0]} 
                  onValueChange={(v) => setFormData(p => ({ ...p, allowed_payment_modes: [v] }))}
                >
                  <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                    <SelectValue placeholder={tr("Bank")} />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-border/50 shadow-xl">
                    {paymentModes.map((m: any) => (
                      <SelectItem key={m._id} value={m.name}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Currency */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm font-medium text-foreground">{tr("Currency *")}</Label>
                  </div>
                  <Select 
                    value={formData.currency || currencies.find((c: any) => c.isdefault)?.name}
                    onValueChange={(v) => setFormData(p => ({ ...p, currency: v }))}
                  >
                    <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                      <SelectValue placeholder={`Default (${symbol})`} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border/50 shadow-xl">
                      {currencies.map((c: any) => (
                        <SelectItem key={c._id} value={c.name}>{c.name} ({c.symbol})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {/* Sale Agent */}
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Sale Agent")}</Label>
                  <Select 
                    value={formData.sale_agent} 
                    onValueChange={(v) => setFormData(p => ({ ...p, sale_agent: v }))}
                  >
                    <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                      <SelectValue placeholder={tr("Select Agent")} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border/50 shadow-xl">
                      {staff.map((s: any) => (
                        <SelectItem key={s._id} value={s._id}>{s.firstname} {s.lastname}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Sales Person */}
              {isPilot && (
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Sales Person")}</Label>
                  <Select 
                    value={formData.salesPerson || "none"} 
                    onValueChange={(v) => setFormData(p => ({ ...p, salesPerson: v === "none" ? "" : v }))}
                  >
                    <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                      <SelectValue placeholder={tr("Select Sales Person")} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border/50 shadow-xl">
                      <SelectItem value="none">{tr("None")}</SelectItem>
                      {staff.map((s: any) => {
                        const name = `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.name || s.email;
                        return (
                          <SelectItem key={s._id || s.id} value={name}>{name}</SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Bank Details */}
              {canUseBankDetails && (
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Bank Details")}</Label>
                  <Select
                    value={formData.bank_detail || "none"}
                    onValueChange={(v) => setFormData(p => ({ ...p, bank_detail: v === "none" ? "" : v }))}
                  >
                    <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                      <SelectValue placeholder={tr("Select Bank Account")} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border/50 shadow-xl">
                      <SelectItem value="none">{tr("None")}</SelectItem>
                      {activeBankDetailsList.map((bd: any) => (
                        <SelectItem key={bd._id} value={bd._id}>
                          {bd.bankName} — {bd.accountNumber}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Invoice Profile (letterhead + UPI QR for the GST Tax Invoice PDF) */}
              {invoiceProfiles.length > 0 && (
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Invoice Profile")}</Label>
                  <Select
                    value={selectedInvoiceProfile?.id || ""}
                    onValueChange={(v) => setFormData(p => ({ ...p, invoice_profile: v, invoice_gstin: "" }))}
                  >
                    <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium" aria-label={tr("Invoice Profile")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border/50 shadow-xl">
                      {invoiceProfiles.map((ip) => (
                        <SelectItem key={ip.id} value={ip.id}>{ip.label || ip.companyName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedProfileGstins.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium text-foreground">{tr("GST Number")}</Label>
                      <Select
                        value={pickGstin(selectedInvoiceProfile, formData.invoice_gstin)}
                        onValueChange={(v) => setFormData(p => ({ ...p, invoice_gstin: v }))}
                      >
                        <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-mono" aria-label={tr("GST Number")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl border-border/50 shadow-xl">
                          {selectedProfileGstins.map((g) => (
                            <SelectItem key={g} value={g} className="font-mono">{g}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  {(selectedInvoiceProfile?.qrImage || selectedInvoiceProfile?.upiId) && (
                    <div className="flex items-center gap-3 rounded-lg border border-border/50 bg-white p-2" data-testid="invoice-profile-qr">
                      <div dangerouslySetInnerHTML={{ __html: profileQrHtml(selectedInvoiceProfile, 72) }} />
                      <div className="text-xs text-slate-700 leading-5">
                        <div className="font-semibold">{selectedInvoiceProfile.companyName || selectedInvoiceProfile.label}</div>
                        {selectedInvoiceProfile.upiId && <div>UPI: {selectedInvoiceProfile.upiId}</div>}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Status and Initial Payment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-border/30 border-dashed">
                {/* Status Selection */}
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Status")}</Label>
                  <Select 
                    value={status} 
                    onValueChange={(val) => {
                      setStatus(val);
                      if (val === "paid") {
                        setAmountPaid(calculations.total);
                      } else if (val === "unpaid" || val === "draft" || val === "cancelled" || val === "overdue") {
                        setAmountPaid("");
                      }
                    }}
                    disabled={isEdit}
                  >
                    <SelectTrigger className="h-10 rounded-lg bg-background border-border/50 shadow-sm font-medium">
                      <SelectValue placeholder={tr("Select Status")} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border/50 shadow-xl">
                      <SelectItem value="unpaid">{tr("Unpaid")}</SelectItem>
                      <SelectItem value="partially_paid">{tr("Partially Paid")}</SelectItem>
                      <SelectItem value="paid">{tr("Paid")}</SelectItem>
                      <SelectItem value="draft">{tr("Draft")}</SelectItem>
                      
                      <SelectItem value="cancelled">{tr("Cancelled")}</SelectItem>
                    </SelectContent>
                  </Select>
                  {isEdit && <p className="text-[9px] text-muted-foreground italic">{tr("Manage status via Payments")}</p>}
                </div>

                {/* Amount Paid */}
                <div className="space-y-2.5">
                  <Label className="text-sm font-medium text-foreground">{tr("Amount Paid")}</Label>
                  <Input 
                    type="number"
                    placeholder={tr("e.g. 50% of total")}
                    className="h-10 rounded-lg border-border/50 bg-background shadow-sm font-bold"
                    value={amountPaid}
                    onChange={(e) => {
                      const val = e.target.value === "" ? "" : Number(e.target.value);
                      setAmountPaid(val);
                      if (typeof val === "number" && val > 0) {
                        if (val >= calculations.total) {
                          setStatus("paid");
                        } else {
                          setStatus("partially_paid");
                        }
                      } else {
                        setStatus("unpaid");
                      }
                    }}
                    disabled={isEdit || (status !== "partially_paid" && status !== "paid")}
                  />
                </div>
              </div>

              {/* Admin Note */}
              <div className="space-y-2.5 pt-4">
                <Label className="text-sm font-medium text-foreground">{tr("Admin Note")}</Label>
                <Textarea 
                  className="min-h-[100px] rounded-lg border-border/50 bg-background p-3 text-sm resize-y"
                  placeholder={tr("Private note for administration...")}
                  value={formData.adminnote}
                  onChange={(e) => setFormData(p => ({ ...p, adminnote: e.target.value }))}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Items Section */}
        <Card className="border border-border/60 shadow-sm rounded-xl bg-background overflow-hidden mt-8">
          <CardContent className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div className="flex items-center gap-4 flex-1 w-full md:w-auto">
                <div className="flex-1 max-w-sm">
                  <ItemSelect
                    placeholder={tr("Select item to add...")}
                    onChange={(item: ItemRecord) => {
                      const taxId = typeof item.tax === "object" && item.tax ? item.tax._id : (typeof item.tax === "string" ? item.tax : "");
                      const gstPct = gstRateFromItem(item);
                      const qty = 1;
                      const rate = item.rate || 0;
                      // Prefill the editable draft row instead of committing straight to
                      // the table — the user reviews/adjusts qty, rate, etc. and confirms
                      // with the checkmark button before it becomes a final line.
                      setNewItem({
                        description: item.name,
                        long_description: item.long_description || "",
                        qty,
                        rate,
                        tax: taxId,
                        unit: item.unit || "",
                        itemGroup: item.group || "",
                        itemHSN: item.hsn_sac_code || "",
                        itemBatch: "",
                        gstPercentage: gstPct,
                        freight_charge: 0,
                        freight_percent: 0,
                        amount: qty * rate
                      });
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Items Table */}
            <TableContainer>
              <Table className="min-w-[2000px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-left min-w-[220px] whitespace-nowrap">
                      <span className="flex items-center gap-2">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {tr("Item")}
                      </span>
                    </TableHead>
                    <TableHead className="text-left min-w-[240px] whitespace-nowrap">{tr("Description")}</TableHead>
                    <TableHead className="text-left min-w-[150px] whitespace-nowrap">{tr("Item Group")}</TableHead>
                    <TableHead className="text-left min-w-[130px] whitespace-nowrap">{tr("HSN")}</TableHead>
                    <TableHead className="text-left min-w-[130px] whitespace-nowrap">{tr("Batch")}</TableHead>
                    <TableHead className="text-left min-w-[100px] whitespace-nowrap">{tr("Qty")}</TableHead>
                    <TableHead className="text-left min-w-[110px] whitespace-nowrap">{tr("Unit")}</TableHead>
                    <TableHead className="text-left min-w-[130px] whitespace-nowrap">{tr("Rate")}</TableHead>
                    <TableHead className="text-left min-w-[130px] whitespace-nowrap">{tr("Sub Total")}</TableHead>
                    <TableHead className="text-left min-w-[120px] whitespace-nowrap">{tr("Freight %")}</TableHead>
                    <TableHead className="text-left min-w-[100px] whitespace-nowrap">{tr("GST %")}</TableHead>
                    <TableHead className="text-left min-w-[180px] whitespace-nowrap">{tr("Tax")}</TableHead>
                    <TableHead className="text-left min-w-[130px] whitespace-nowrap">{tr("Tax Amount")}</TableHead>
                    <TableHead className="text-left min-w-[140px] whitespace-nowrap">{tr("Amount")}</TableHead>
                    <TableHead className="text-right min-w-[80px]">
                      <Settings className="h-4 w-4 ml-auto opacity-50" />
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* New Item Input Row */}
                  <TableRow className="bg-primary/5 group">
                    <TableCell className="align-top">
                      <Textarea 
                        placeholder={tr("Description")} 
                        className="min-h-[80px] rounded-xl border-border/50 bg-background shadow-sm text-xs font-medium resize-none"
                        value={newItem.description}
                        onChange={(e) => setNewItem(p => ({ ...p, description: e.target.value }))}
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Textarea
                        placeholder={tr("Long description")}
                        className="min-h-[80px] rounded-xl border-border/50 bg-background shadow-sm text-xs font-medium resize-none"
                        value={newItem.long_description}
                        onChange={(e) => setNewItem(p => ({ ...p, long_description: e.target.value }))}
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        placeholder={tr("Item Group")}
                        value={newItem.itemGroup}
                        onChange={(e) => setNewItem(p => ({ ...p, itemGroup: e.target.value }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        placeholder={tr("HSN")}
                        value={newItem.itemHSN}
                        onChange={(e) => setNewItem(p => ({ ...p, itemHSN: e.target.value }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        placeholder={tr("Batch")}
                        value={newItem.itemBatch}
                        onChange={(e) => setNewItem(p => ({ ...p, itemBatch: e.target.value }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        type="number"
                        value={newItem.qty}
                        onChange={(e) => setNewItem(p => ({ ...p, qty: Number(e.target.value) }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        placeholder={tr("Unit")}
                        value={newItem.unit}
                        onChange={(e) => setNewItem(p => ({ ...p, unit: e.target.value }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        placeholder={tr("Rate")}
                        type="number"
                        value={newItem.rate}
                        onChange={(e) => setNewItem(p => ({ ...p, rate: Number(e.target.value) }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top font-bold text-muted-foreground">
                      {formatDocAmount(newItem.qty * newItem.rate)}
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        placeholder={tr("Freight %")}
                        type="number"
                        value={newItem.freight_percent}
                        onChange={(e) => setNewItem(p => ({ ...p, freight_percent: Number(e.target.value) }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                      <p className="text-[10px] text-muted-foreground mt-1">= {formatDocAmount(newItem.freight_charge)}</p>
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        type="number"
                        placeholder={tr("GST %")}
                        value={newItem.gstPercentage}
                        onChange={(e) => setNewItem(p => ({ ...p, gstPercentage: Number(e.target.value) }))}
                        className="h-10 w-full min-w-0 px-2.5 rounded-xl border-border/50 bg-background shadow-sm text-xs font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disableVoice
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Select value={newItem.tax} onValueChange={(v) => setNewItem(p => ({ ...p, tax: v }))}>
                        <SelectTrigger className="h-10 rounded-xl bg-background border-border/50 shadow-sm text-xs font-bold">
                          <SelectValue placeholder={tr("No Tax")} />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl border-border/50">
                          <SelectItem value="none">{tr("No Tax")}</SelectItem>
                          {taxes.map((t: any) => (
                            <SelectItem key={t._id} value={t._id}>{t.name} ({t.taxrate}%)</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    {(() => {
                      const taxRate = lineTaxRate(newItem);
                      const taxable = newItem.qty * newItem.rate + (Number(newItem.freight_charge) || 0);
                      const taxAmt = taxable * (taxRate / 100);
                      return (
                        <>
                          <TableCell className="align-top font-bold text-muted-foreground">
                            {formatDocAmount(taxAmt)}
                          </TableCell>
                          <TableCell className="align-top font-black text-foreground">
                            {formatDocAmount(taxable + taxAmt)}
                          </TableCell>
                        </>
                      );
                    })()}
                    <TableCell className="align-top text-right">
                      <div className="flex flex-col items-end gap-1">
                        <Button
                          size="icon"
                          className="h-8 w-8 rounded-lg bg-slate-900 shadow-md hover:scale-110 transition-transform"
                          onClick={addItem}
                          title={editingItemId ? tr("Update item") : tr("Add item")}
                          aria-label={editingItemId ? tr("Update item") : tr("Add item")}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        {editingItemId && (
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={cancelEditItem} title={tr("Cancel edit")} aria-label={tr("Cancel edit")}>
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>

                  {/* Added Items List */}
                  {items.map((item) => {
                    const taxRate = lineTaxRate(item);
                    const itemFreight = Number(item.freight_charge) || 0;
                    const taxable = item.qty * item.rate + itemFreight;
                    const taxAmt = taxable * (taxRate / 100);
                    return (
                    <TableRow key={item.id} data-testid="invoice-item-row" className={editingItemId === item.id ? "bg-amber-50 dark:bg-amber-950/30" : undefined}>
                      <TableCell className="align-top font-bold">
                        {item.description}
                        {editingItemId === item.id && <span className="ml-2 text-[10px] font-semibold text-amber-600">{tr("Editing above")}</span>}
                      </TableCell>
                      <TableCell className="align-top text-muted-foreground leading-relaxed">{item.long_description}</TableCell>
                      <TableCell className="align-top font-medium text-muted-foreground">{item.itemGroup || "-"}</TableCell>
                      <TableCell className="align-top font-medium text-muted-foreground">{item.itemHSN || "-"}</TableCell>
                      <TableCell className="align-top font-medium text-muted-foreground">{item.itemBatch || "-"}</TableCell>
                      <TableCell className="align-top font-bold">{item.qty}</TableCell>
                      <TableCell className="align-top font-medium text-muted-foreground">{item.unit || "-"}</TableCell>
                      <TableCell className="align-top font-bold whitespace-nowrap">{formatDocAmount(item.rate)}</TableCell>
                      <TableCell className="align-top font-bold text-muted-foreground whitespace-nowrap">{formatDocAmount(item.qty * item.rate)}</TableCell>
                      <TableCell className="align-top font-bold text-muted-foreground whitespace-nowrap">{formatDocAmount(itemFreight)}</TableCell>
                      <TableCell className="align-top font-medium text-muted-foreground">{item.gstPercentage || 0}%</TableCell>
                      <TableCell className="align-top font-black text-muted-foreground">
                        {taxes.find(t => t._id === item.tax)?.name || (item.gstPercentage ? `${item.gstPercentage}%` : "No Tax")}
                      </TableCell>
                      <TableCell className="align-top font-bold text-muted-foreground whitespace-nowrap">{formatDocAmount(taxAmt)}</TableCell>
                      <TableCell className="align-top font-black text-primary whitespace-nowrap">{formatDocAmount(taxable + taxAmt)}</TableCell>
                      <TableCell className="align-top text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => startEditItem(item)} title={tr("Edit item")} aria-label={tr("Edit item")}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10" onClick={() => removeItem(item.id)} title={tr("Remove item")} aria-label={tr("Remove item")}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>

            {/* Calculations and Notes Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 pt-8">
              {/* Additional Notes */}
              <div className="space-y-8">
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-foreground">{tr("Client Note")}</Label>
                  <Textarea 
                    className="min-h-[100px] rounded-lg border-border/50 bg-background p-3 text-sm resize-y"
                    placeholder={tr("Note for the client...")}
                    value={formData.client_note}
                    onChange={(e) => setFormData(p => ({ ...p, client_note: e.target.value }))}
                  />
                </div>
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-foreground">{tr("Terms & Conditions")}</Label>
                  <Textarea 
                    className="min-h-[100px] rounded-lg border-border/50 bg-background p-3 text-sm resize-y"
                    placeholder={tr("Invoice terms and conditions...")}
                    value={formData.terms}
                    onChange={(e) => setFormData(p => ({ ...p, terms: e.target.value }))}
                  />
                </div>
              </div>

              {/* Totals Box */}
              <div className="space-y-3 bg-muted/20 p-4 sm:p-6 rounded-xl border border-border/50 h-fit self-end w-full">
                <div className="flex justify-between items-center text-sm font-bold text-muted-foreground border-b border-border/30 pb-4">
                  <span>{tr("Sub Total :")}</span>
                  <span className="text-foreground">{formatDocAmount(calculations.subTotal)}</span>
                </div>

                {calculations.totalFreight > 0 && (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-sm font-bold text-muted-foreground">{tr("Freight")}</span>
                    <span className="text-sm font-bold text-foreground">{formatDocAmount(calculations.totalFreight)}</span>
                  </div>
                )}

                <div className="flex justify-between items-center py-2">
                  <span className="text-sm font-bold text-muted-foreground">{tr("Discount")}</span>
                  <div className="flex items-center gap-3">
                    <Input 
                      type="number" 
                      className="h-9 w-20 rounded-lg border-border/50 bg-background shadow-sm text-xs font-bold text-center"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value))}
                    />
                    <Select value={discountType} onValueChange={setDiscountType}>
                      <SelectTrigger className="h-9 w-28 rounded-lg bg-background border-border/50 shadow-sm text-[10px] font-black uppercase tracking-widest">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl border-border/50">
                        <SelectItem value="percent">{tr("% (Percentage)")}</SelectItem>
                        <SelectItem value="fixed">{tr("Fixed Rate")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <span className="text-sm font-bold text-destructive min-w-[60px] text-right">
                      -{formatDocAmount(calculations.discountAmount)}
                    </span>
                  </div>
                </div>

                {(!customer || calculations.totalTax === 0) ? (
                  <div className="flex justify-between items-center py-2">
                    <span className="text-sm font-bold text-muted-foreground">{tr("Total Tax")}</span>
                    <span className="text-sm font-bold text-foreground min-w-[60px] text-right">
                      {formatDocAmount(calculations.totalTax)}
                    </span>
                  </div>
                ) : (
                  (() => {
                    const isIntra = isIntraState();
                    return isIntra ? (
                      <>
                        <div className="flex justify-between items-center py-1">
                          <span className="text-sm font-bold text-muted-foreground">{tr("CGST")}</span>
                          <span className="text-sm font-bold text-foreground min-w-[60px] text-right">
                            {formatDocAmount(calculations.totalTax / 2)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1">
                          <span className="text-sm font-bold text-muted-foreground">{tr("SGST")}</span>
                          <span className="text-sm font-bold text-foreground min-w-[60px] text-right">
                            {formatDocAmount(calculations.totalTax / 2)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm font-bold text-muted-foreground">{tr("IGST")}</span>
                        <span className="text-sm font-bold text-foreground min-w-[60px] text-right">
                          {formatDocAmount(calculations.totalTax)}
                        </span>
                      </div>
                    );
                  })()
                )}

                <div className="flex justify-between items-center py-2">
                  <span className="text-sm font-bold text-muted-foreground">{tr("Adjustment")}</span>
                  <div className="flex items-center gap-3">
                    <Input 
                      type="number" 
                      className="h-9 w-32 rounded-lg border-border/50 bg-background shadow-sm text-xs font-bold text-center"
                      value={adjustmentValue}
                      onChange={(e) => setAdjustmentValue(Number(e.target.value))}
                    />
                    <span className="text-sm font-bold text-foreground min-w-[60px] text-right">
                      {formatDocAmount(Number(adjustmentValue))}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-6 border-t-2 border-primary/20">
                  <span className="text-base font-semibold">{tr("Total")}</span>
                  <span className="text-xl font-bold">{formatDocAmount(calculations.total)}</span>
                </div>

                {typeof amountPaid === "number" && amountPaid > 0 && (() => {
                  const amountDue = Math.max(calculations.total - amountPaid, 0);
                  return (
                    <>
                      <div className="flex justify-between items-center py-2 text-sm font-bold text-emerald-600">
                        <span>{tr("Amount Paid :")}</span>
                        <span>{formatDocAmount(amountPaid)}</span>
                      </div>
                      <div className="flex justify-between items-center pt-4 border-t border-dashed border-border/40">
                        <span className="text-sm font-black uppercase tracking-widest text-muted-foreground">{tr("Amount Due :")}</span>
                        <span className={cn("text-lg font-black", amountDue > 0 ? "text-rose-600" : "text-emerald-600")}>
                          {formatDocAmount(amountDue)}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Final Actions */}
            <div className="pt-6 flex flex-wrap gap-3 items-center justify-end">
              <Button
                variant="ghost"
                className="h-10 px-4 rounded-lg text-sm text-muted-foreground"
                disabled={mutation.isPending}
                onClick={() => navigate(-1)}
              >
                {tr("Cancel")}
              </Button>
              <Button
                variant="outline"
                className="h-10 px-4 rounded-lg text-sm font-semibold"
                disabled={mutation.isPending}
                onClick={() => handleSave('draft')}
              >
                {tr("Save as Draft")}
              </Button>
              <div className="flex items-center -space-x-px">
                <Button
                  className="h-10 px-6 rounded-l-lg rounded-r-none text-sm font-semibold border-r border-white/10"
                  disabled={mutation.isPending}
                  onClick={() => handleSave('save')}
                >
                  {mutation.isPending ? "Saving..." : "Save"}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="h-10 px-3 rounded-l-none rounded-r-lg" disabled={mutation.isPending} aria-label={tr("More save options")}>
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => handleSave('sent')}>{tr("Save & Send")}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSave('sent_later')}>{tr("Save & Send Later")}</DropdownMenuItem>
                    {!isEdit && <DropdownMenuItem onClick={() => handleSave('recorded')}>{tr("Save & Record Payment")}</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      <AddItemModal 
        open={isAddItemModalOpen}
        onOpenChange={setIsAddItemModalOpen}
        newItem={newItem}
        setNewItem={setNewItem}
        onAdd={addItem}
        taxes={taxes}
      />
    </DashboardLayout>
  );
}

function AddItemModal({ open, onOpenChange, newItem, setNewItem, onAdd, taxes }: any) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-2xl bg-white dark:bg-slate-900 flex flex-col max-h-[85vh]">
        <div className="bg-slate-50 dark:bg-slate-800/50 px-8 py-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-4 tracking-tight">
              <div className="p-2.5 shrink-0 bg-primary/10 rounded-2xl">
                <Plus className="h-6 w-6 shrink-0 text-primary" />
              </div>
              {tr("Add New Item")}
            </DialogTitle>
          </DialogHeader>
        </div>

        <div className="p-8 space-y-6 overflow-y-auto bg-white dark:bg-slate-900 flex-1">
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Description")}</Label>
            <Input 
              placeholder={tr("Item name")} 
              value={newItem.description}
              onChange={(e) => setNewItem((p: any) => ({ ...p, description: e.target.value }))}
              className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Long Description")}</Label>
            <Textarea 
              placeholder={tr("Details...")} 
              value={newItem.long_description}
              onChange={(e) => setNewItem((p: any) => ({ ...p, long_description: e.target.value }))}
              className="min-h-[100px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-medium resize-none p-4 focus-visible:ring-1 focus-visible:ring-primary/30"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Item Group")}</Label>
              <Input
                value={newItem.itemGroup}
                onChange={(e) => setNewItem((p: any) => ({ ...p, itemGroup: e.target.value }))}
                className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Item HSN")}</Label>
              <Input
                value={newItem.itemHSN}
                onChange={(e) => setNewItem((p: any) => ({ ...p, itemHSN: e.target.value }))}
                className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Item Batch")}</Label>
              <Input
                value={newItem.itemBatch}
                onChange={(e) => setNewItem((p: any) => ({ ...p, itemBatch: e.target.value }))}
                className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Unit")}</Label>
              <Input
                value={newItem.unit}
                onChange={(e) => setNewItem((p: any) => ({ ...p, unit: e.target.value }))}
                className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Qty")}</Label>
              <Input
                type="number"
                value={newItem.qty}
                onChange={(e) => setNewItem((p: any) => ({ ...p, qty: Number(e.target.value) }))}
                className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Rate")}</Label>
              <Input
                type="number"
                value={newItem.rate}
                onChange={(e) => setNewItem((p: any) => ({ ...p, rate: Number(e.target.value) }))}
                className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("GST Percentage")}</Label>
            <Input
              type="number"
              value={newItem.gstPercentage}
              onChange={(e) => setNewItem((p: any) => ({ ...p, gstPercentage: Number(e.target.value) }))}
              className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus-visible:ring-1 focus-visible:ring-primary/30"
            />
          </div>
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">{tr("Tax")}</Label>
            <Select value={newItem.tax} onValueChange={(v) => setNewItem((p: any) => ({ ...p, tax: v }))}>
              <SelectTrigger className="h-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl font-bold focus:ring-1 focus:ring-primary/30">
                <SelectValue placeholder={tr("No Tax")} />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl">
                <SelectItem value="none">{tr("No Tax")}</SelectItem>
                {taxes.map((t: any) => (
                  <SelectItem key={t._id} value={t._id}>{t.name} ({t.taxrate}%)</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="p-8 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="rounded-2xl font-bold h-12 px-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100">{tr("Cancel")}</Button>
          <Button className="rounded-2xl px-12 h-12 shadow-lg shadow-primary/20 font-black tracking-widest uppercase text-xs text-white" onClick={onAdd}>{tr("Save")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
