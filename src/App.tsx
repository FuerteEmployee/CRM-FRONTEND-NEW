import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { TourContinuation } from "@/components/shared/PageTourButton";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect as useAreaEffect, lazy, Suspense } from "react";
import { setCssArea, cssAreaForPath, clearThemeFromDom } from "@/lib/themeUtils";

// Theme Style > Custom CSS: switch between the "Admin Area" and "Customers Area" CSS.
function CssAreaSync() {
  const { pathname } = useLocation();
  useAreaEffect(() => {
    setCssArea(cssAreaForPath(pathname));
    const isPublic =
      pathname === "/" ||
      pathname === "/welcome" ||
      pathname === "/modules" ||
      pathname.includes("/login") ||
      pathname.includes("/forgot-password") ||
      pathname.startsWith("/register");

    if (isPublic) {
      const hasSession = localStorage.getItem("crm_user") || localStorage.getItem("crm_client");
      if (!hasSession) {
        clearThemeFromDom({ resetToLightMode: true });
      }
    }
  }, [pathname]);
  return null;
}
import { PermissionProvider, usePermissionContext } from "@/context/PermissionContext";
import { getLandingPath } from "@/lib/landingPath";
import { isSuperAdminEnabled } from "@/lib/panelBranding";
import { ModuleGuard } from "@/components/layout/ModuleGuard";
import { Loader2 } from "lucide-react";
import { Navigate } from "react-router-dom";
import Login from "./pages/Login";
import LandingPage from "./pages/LandingPage";
const Modules3DLanding = lazy(() => import("./pages/Modules3DLanding"));
import StaffLogin from "./pages/staff/StaffLogin";
import ForgotPassword from "./pages/ForgotPassword";
import Dashboard from "./pages/Dashboard";
import Projects from "./pages/Projects";
import ProjectCreate from "./pages/ProjectCreate";
import ProjectView from "./pages/ProjectView";
import Tasks from "./pages/Tasks";
import TaskOverview from "./pages/TaskOverview";
import TaskCreate from "./pages/TaskCreate";
import Customers from "./pages/Customers";
import Invoices from "./pages/Invoices";
import Contacts from "./pages/Contacts";
import Expenses from "./pages/Expenses";
import Purchases from "./pages/Purchases";
import Vendors from "./pages/Vendors";
import VendorView from "./pages/VendorView";
import ExpenseCreate from "./pages/ExpenseCreate";

import Profile from "./pages/Profile";
import ActivityLogs from "./pages/ActivityLogs";
import TicketPipeLog from "./pages/TicketPipeLog";
import TicketCreate from "./pages/TicketCreate";
import TicketView from "./pages/TicketView";
import Calendar from "./pages/Calendar";
import Leads from "./pages/Leads";
import LeadsDashboard from "./pages/dashboards/LeadsDashboard";
import InvoicesDashboard from "./pages/dashboards/InvoicesDashboard";
import PaymentsDashboard from "./pages/dashboards/PaymentsDashboard";
import ProjectsDashboard from "./pages/dashboards/ProjectsDashboard";
import TasksDashboard from "./pages/dashboards/TasksDashboard";
import CustomersDashboard from "./pages/dashboards/CustomersDashboard";
import ProposalsDashboard from "./pages/dashboards/ProposalsDashboard";
import EstimatesDashboard from "./pages/dashboards/EstimatesDashboard";
import QuotationsDashboard from "./pages/dashboards/QuotationsDashboard";
import EstimateRequestDashboard from "./pages/dashboards/EstimateRequestDashboard";
import CreditNotesDashboard from "./pages/dashboards/CreditNotesDashboard";
import ExpensesDashboard from "./pages/dashboards/ExpensesDashboard";
import PurchasesDashboard from "./pages/dashboards/PurchasesDashboard";
import PurchaseOrdersDashboard from "./pages/dashboards/PurchaseOrdersDashboard";
import VendorsDashboard from "./pages/dashboards/VendorsDashboard";
import ItemsDashboard from "./pages/dashboards/ItemsDashboard";
import SubscriptionsDashboard from "./pages/dashboards/SubscriptionsDashboard";
import ContractsDashboard from "./pages/dashboards/ContractsDashboard";
import SupportDashboard from "./pages/dashboards/SupportDashboard";
import MeetingsDashboard from "./pages/dashboards/MeetingsDashboard";
import GoalsDashboard from "./pages/dashboards/GoalsDashboard";
import LeadView from "./pages/LeadView";
import CallingAgent from "./pages/CallingAgent";
import WebsiteForms from "./pages/WebsiteForms";
import WhatsAppMarketing from "./pages/WhatsAppMarketing";
import SocialOverview from "./pages/social/SocialOverview";
import CameraTracking from "./pages/camera/CameraTracking";
import SocialAccounts from "./pages/social/SocialAccounts";
import SocialPosts from "./pages/social/SocialPosts";
import SocialComments from "./pages/social/SocialComments";
import SocialPublishing from "./pages/social/SocialPublishing";
import SocialAnalytics from "./pages/social/SocialAnalytics";
import SocialEmployeeActivities from "./pages/social/SocialEmployeeActivities";
import SocialActivityHistory from "./pages/social/SocialActivityHistory";
import SocialSyncManagement from "./pages/social/SocialSyncManagement";
import Subscriptions from "./pages/Subscriptions";
import SubscriptionCreate from "./pages/SubscriptionCreate";
import SubscriptionWebsite from "./pages/SubscriptionWebsite";
import SubscriptionPricing from "./pages/SubscriptionPricing";
import Contracts from "./pages/Contracts";
import ContractView from "./pages/ContractView";
import Support from "./pages/Support";
import EstimateRequest from "./pages/EstimateRequest";
import KnowledgeBase from "./pages/KnowledgeBase";
import Chat from "./pages/Chat";
import NotificationsPage from "./pages/Notifications";
import TimeTracking from "./pages/TimeTracking";
import Utilities from "./pages/Utilities";
import Reports from "./pages/Reports";
import Proposals from "./pages/Proposals";
import ProposalCreate from "./pages/ProposalCreate";
import Estimates from "./pages/Estimates";
import EstimateCreate from "./pages/EstimateCreate";
import Payments from "./pages/Payments";
import CreditNotes from "./pages/CreditNotes";
import CreditNoteCreate from "./pages/CreditNoteCreate";
import Items from "./pages/Items";
import Media from "./pages/Media";
import BulkExport from "./pages/BulkExport";
import Announcements from "./pages/Announcements";
import AnnouncementCreate from "./pages/AnnouncementCreate";
import Goals from "./pages/Goals";
import GoalCreate from "./pages/GoalCreate";
import Meetings from "./pages/Meetings";
import MeetingRoom from "./pages/MeetingRoom";
import Bookmarks from "./pages/Bookmarks";
import Credentials from "./pages/Credentials";
import BrowserAnalytics from "./pages/BrowserAnalytics";
import { ReportSales, ReportExpenses, ReportExpensesVsIncome, ReportLeads, ReportTimesheets, ReportKBArticles, ReportPurchase, ReportGate } from "./pages/ReportPages";
import { ReportProjectWork, ReportStaffWork, ReportCustomerWork } from "./pages/WorkReports";
const StaffPerformance = lazy(() => import("./pages/StaffPerformance"));
import { PendingTasksLogoutDialog } from "./components/layout/PendingTasksLogoutDialog";
import { WorkStartPrompt, WorkLogoutDialog } from "./components/layout/WorkTimerWidget";
import { WorkTimerProvider } from "./context/WorkTimerContext";
import CustomerView from "./pages/CustomerView";
import InvoiceCreate from "./pages/InvoiceCreate";
import QuotationModule from "./pages/quotations/QuotationModule";
import PurchaseOrders from "./pages/purchase-orders/PurchaseOrders";
import OnlineOrders from "./pages/OnlineOrders";
import OnlineCustomers from "./pages/OnlineCustomers";
import FAQ from "./pages/FAQ";
import NotFound from "./pages/NotFound";
import SessionExpired from "./pages/SessionExpired";
import Setup from "./pages/Setup";
// Setup sub-pages
import SetupStaff from "./pages/setup/SetupStaff";
import SetupCustomerGroups from "./pages/setup/SetupCustomerGroups";
import SetupSupportDepartments from "./pages/setup/SetupSupportDepartments";
import SetupPredefinedReplies from "./pages/setup/SetupPredefinedReplies";
import SetupTicketPriority from "./pages/setup/SetupTicketPriority";
import SetupTicketStatuses from "./pages/setup/SetupTicketStatuses";
import SetupServices from "./pages/setup/SetupServices";
import SetupSpamFilters from "./pages/setup/SetupSpamFilters";
import SetupLeadsSources from "./pages/setup/SetupLeadsSources";
import SetupLeadsStatuses from "./pages/setup/SetupLeadsStatuses";
import SetupLeadsEmailIntegration from "./pages/setup/SetupLeadsEmailIntegration";
import SetupLeadsWebToLead from "./pages/setup/SetupLeadsWebToLead";
import SetupTaxRates from "./pages/setup/SetupTaxRates";
import SetupCurrencies from "./pages/setup/SetupCurrencies";
import SetupPaymentModes from "./pages/setup/SetupPaymentModes";
import SetupExpensesCategories from "./pages/setup/SetupExpensesCategories";
import SetupBankDetails from "./pages/setup/SetupBankDetails";
import SetupContractTypes from "./pages/setup/SetupContractTypes";
import SetupEstimateRequestFormFields from "./pages/setup/SetupEstimateRequestFormFields";
import SetupEstimateStatus from "./pages/setup/SetupEstimateStatus";
import SetupEstimateRequestForms from "./pages/setup/SetupEstimateRequestForms";
import EstimateRequestFormPreview from "./pages/setup/EstimateRequestFormPreview";
import SetupModules from "./pages/setup/SetupModules";
import SetupEmailTemplates from "./pages/setup/SetupEmailTemplates";
import EmailTemplateEdit from "./pages/setup/EmailTemplateEdit";
import SetupCustomFields from "./pages/setup/SetupCustomFields";
import SetupGDPR from "./pages/setup/SetupGDPR";
import SetupRoles from "./pages/setup/SetupRoles";
import SetupThemeStyle from "./pages/setup/SetupThemeStyle";
import SetupFuerteAILogs from "./pages/setup/SetupFuerteAILogs";
import SetupSettings from "./pages/setup/SetupSettings";
import SetupHelp from "./pages/setup/SetupHelp";
import SetupStaffForm from "./pages/setup/SetupStaffForm";
import EstimateRequestFormBuilder from "./pages/setup/EstimateRequestFormBuilder";
import SetupMainSidebar from "./pages/setup/SetupMainSidebar";
import SetupQuotationTypes from "./pages/setup/SetupQuotationTypes";
import PublicForm from "./pages/PublicForm";
import { ClientLayout } from "./components/layout/ClientLayout";
import ClientLogin from "./pages/client/ClientLogin";
import ClientDashboard from "./pages/client/ClientDashboard";
import ClientProjects from "./pages/client/ClientProjects";
import ClientInvoices from "./pages/client/ClientInvoices";
import ClientContracts from "./pages/client/ClientContracts";
import ClientEstimates from "./pages/client/ClientEstimates";
import ClientProposals from "./pages/client/ClientProposals";
import ClientSupport from "./pages/client/ClientSupport";
import ClientKnowledgeBase from "./pages/client/ClientKnowledgeBase";
import { SuperAdminLayout } from "./components/layout/SuperAdminLayout";
import SuperAdminDashboard from "./pages/super-admin/SuperAdminDashboard";
import SuperAdminPlans from "./pages/super-admin/SuperAdminPlans";
import SuperAdminCompanies from "./pages/super-admin/SuperAdminCompanies";
import SuperAdminBilling from "./pages/super-admin/SuperAdminBilling";
import SuperAdminAlerts from "./pages/super-admin/SuperAdminAlerts";
import SuperAdminProfile from "./pages/super-admin/SuperAdminProfile";
import SuperAdminSettings from "./pages/super-admin/SuperAdminSettings";
import SuperAdminServerAnalytics from "./pages/super-admin/SuperAdminServerAnalytics";
import SuperAdminServerDetails from "./pages/super-admin/SuperAdminServerDetails";
import SuperAdminServerHealth from "./pages/super-admin/SuperAdminServerHealth";

import { HRMSEntry } from "./hrms/HRMSEntry";



// Shown while the session check runs, instead of a blank page.
const SessionCheck = () => (
  <div className="flex h-screen items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
  </div>
);

// /admin and /staff mount the same pages (renderCommonRoutes), so a link
// shared from one area (navbar Share) opens the same page in the other.
const switchArea = (location: { pathname: string; search: string; hash: string }, to: "/admin" | "/staff") =>
  `${location.pathname.replace(/^\/(admin|staff)/, to)}${location.search}${location.hash}`;

// Admin Route Protection
const AdminProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, isAdmin, isStaff, permissions, loading } = usePermissionContext();
  const location = useLocation();
  if (loading) return <SessionCheck />;
  if (!user) return <Navigate to="/admin/login" replace />;
  // A super admin has no company of their own — the company CRM would only
  // show empty "Fuerte CRM" data. Keep them in the Super Admin panel.
  if (user.is_superadmin && isSuperAdminEnabled()) return <Navigate to="/super-admin/dashboard" replace />;
  if (isStaff) return <Navigate to={switchArea(location, "/staff")} replace />;
  if (!isAdmin) return <Navigate to={getLandingPath(user, permissions, isStaff)} replace />;
  return <ModuleGuard>{children}</ModuleGuard>;
};

// Staff Route Protection
const StaffProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, isAdmin, isStaff, permissions, loading } = usePermissionContext();
  const location = useLocation();
  if (loading) return <SessionCheck />;
  if (!user) return <Navigate to="/staff/login" replace />;
  if (isAdmin) return <Navigate to={switchArea(location, "/admin")} replace />;
  if (!isStaff) return <Navigate to={getLandingPath(user, permissions, false)} replace />;
  return <ModuleGuard>{children}</ModuleGuard>;
};

// Generic Auth Route Protection (Any logged in user)
const AuthProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = usePermissionContext();
  if (loading) return <SessionCheck />;
  if (!user) return <Navigate to="/admin/login" replace />;
  // Same as AdminProtectedRoute: company pages (incl. HRMS) aren't for super admins.
  if (user.is_superadmin && isSuperAdminEnabled()) return <Navigate to="/super-admin/dashboard" replace />;
  return <ModuleGuard>{children}</ModuleGuard>;
};


// Redirect logged-out users away from super-admin protected pages
const SuperAdminProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = usePermissionContext();
  if (loading) return <SessionCheck />;
  if (!isSuperAdminEnabled()) return <Navigate to="/admin/login" replace />;
  if (!user) return <Navigate to="/super-admin/login" replace />;
  if (!user.is_superadmin) return <Navigate to="/admin/login" replace />;
  return <>{children}</>;
};

// Login pages are always shown, even with a cached session — a stale session
// must never let someone in without submitting valid credentials for the
// account they typed. AlreadyLoggedInBanner (rendered by the login pages
// themselves) gives an already-logged-in user an explicit way to continue
// to their dashboard or log out, instead of silently bouncing them there.
const PublicRoute = ({ children }: { children: React.ReactNode }) => {
  const { loading } = usePermissionContext();
  if (loading) return <SessionCheck />;
  return <>{children}</>;
};

// Dedicated/white-labeled instances (no self-service signup) — visitors
// should land on login, never the generic Fuerte CRM pricing/signup page.
// "localhost"/"127.0.0.1" included so this is testable from a local dev
// server too — remove before deploying if you need to see the signup page locally.
const isWhiteLabelHost = () =>
  ["rudraverse.trinetratechnoworld.com", "crm.beontimeofficial.com", "crm.citysmile.in", "crm.kiranenginers.com", "crm.offixnest.com", "localhost", "127.0.0.1"].includes(
    window.location.hostname
  );

// Of those, the hosts where new companies may still sign up on /welcome
// (the Login page's "Sign up" link). The root "/" still opens the login page.
const SIGNUP_HOSTS = ["crm.beontimeofficial.com"];
const allowsSignup = () => SIGNUP_HOSTS.includes(window.location.hostname);

// Smart root: checks who is logged in and sends them to the right place
//  - Admin logged in  → /admin/dashboard
//  - Client logged in → /dashboard (client dashboard)
//  - Nobody           → /admin/login
const SmartRoot = () => {
  const { user, permissions, isStaff, loading } = usePermissionContext();
  if (loading) return <SessionCheck />; // wait for admin session check

  if (user) {
    return <Navigate to={getLandingPath(user, permissions, isStaff)} replace />;
  }

  const clientSession = localStorage.getItem("crm_client");
  if (clientSession) {
    // Client is logged in
    return <Navigate to="/dashboard" replace />;
  }

  if (isWhiteLabelHost()) {
    return <Navigate to="/admin/login" replace />;
  }

  // Nobody is logged in — show the public landing page (pricing + signup)
  return <Navigate to="/welcome" replace />;
};


const renderCommonRoutes = (Wrapper: React.FC<{ children: React.ReactNode }>) => (
  <>
    <Route path="dashboard" element={<Wrapper><Dashboard /></Wrapper>} />
    <Route path="projects" element={<Wrapper><Projects /></Wrapper>} />
    <Route path="projects/dashboard" element={<Wrapper><ProjectsDashboard /></Wrapper>} />
    <Route path="projects/create" element={<Wrapper><ProjectCreate /></Wrapper>} />
    <Route path="projects/edit/:id" element={<Wrapper><ProjectCreate /></Wrapper>} />
    <Route path="projects/view/:id" element={<Wrapper><ProjectView /></Wrapper>} />
    <Route path="tasks" element={<Wrapper><Tasks /></Wrapper>} />
    <Route path="tasks/dashboard" element={<Wrapper><TasksDashboard /></Wrapper>} />
    <Route path="tasks/overview" element={<Wrapper><TaskOverview /></Wrapper>} />
    <Route path="tasks/create" element={<Wrapper><TaskCreate /></Wrapper>} />
    <Route path="tasks/edit/:id" element={<Wrapper><TaskCreate /></Wrapper>} />
    <Route path="customers" element={<Wrapper><Customers /></Wrapper>} />
    <Route path="customers/dashboard" element={<Wrapper><CustomersDashboard /></Wrapper>} />
    <Route path="customers/:id" element={<Wrapper><CustomerView /></Wrapper>} />
    <Route path="contacts" element={<Wrapper><Contacts /></Wrapper>} />
    <Route path="invoices" element={<Wrapper><Invoices /></Wrapper>} />
    <Route path="invoices/dashboard" element={<Wrapper><InvoicesDashboard /></Wrapper>} />
    <Route path="invoices/create/:clientId?" element={<Wrapper><InvoiceCreate /></Wrapper>} />
    <Route path="invoices/edit/:id" element={<Wrapper><InvoiceCreate /></Wrapper>} />
    <Route path="quotations" element={<Wrapper><QuotationModule /></Wrapper>} />
    <Route path="quotations/dashboard" element={<Wrapper><QuotationsDashboard /></Wrapper>} />
    <Route path="purchases" element={<Wrapper><Purchases /></Wrapper>} />
    <Route path="purchase-orders" element={<Wrapper><PurchaseOrders /></Wrapper>} />
    <Route path="online-orders" element={<Wrapper><OnlineOrders /></Wrapper>} />
    <Route path="online-customers" element={<Wrapper><OnlineCustomers /></Wrapper>} />
    <Route path="vendors" element={<Wrapper><Vendors /></Wrapper>} />
    <Route path="vendors/:id" element={<Wrapper><VendorView /></Wrapper>} />
    <Route path="expenses" element={<Wrapper><Expenses /></Wrapper>} />
    <Route path="expenses/create" element={<Wrapper><ExpenseCreate /></Wrapper>} />
    <Route path="expenses/edit/:id" element={<Wrapper><ExpenseCreate /></Wrapper>} />
    <Route path="profile" element={<Wrapper><Profile /></Wrapper>} />
    <Route path="activity" element={<Wrapper><ActivityLogs /></Wrapper>} />
    <Route path="ticket-pipe-log" element={<Wrapper><TicketPipeLog /></Wrapper>} />
    <Route path="calendar" element={<Wrapper><Calendar /></Wrapper>} />
    <Route path="leads" element={<Wrapper><Leads /></Wrapper>} />
    <Route path="leads/dashboard" element={<Wrapper><LeadsDashboard /></Wrapper>} />
    <Route path="leads/:id" element={<Wrapper><LeadView /></Wrapper>} />
    <Route path="calling-agent" element={<Wrapper><CallingAgent /></Wrapper>} />
    <Route path="website-forms" element={<Wrapper><WebsiteForms /></Wrapper>} />
    <Route path="whatsapp" element={<Wrapper><WhatsAppMarketing /></Wrapper>} />
    <Route path="social" element={<Navigate to="overview" replace />} />
    <Route path="social/overview" element={<Wrapper><SocialOverview /></Wrapper>} />
    <Route path="social/accounts" element={<Wrapper><SocialAccounts /></Wrapper>} />
    <Route path="social/posts" element={<Wrapper><SocialPosts /></Wrapper>} />
    <Route path="social/comments" element={<Wrapper><SocialComments /></Wrapper>} />
    <Route path="social/publishing" element={<Wrapper><SocialPublishing /></Wrapper>} />
    <Route path="social/analytics" element={<Wrapper><SocialAnalytics /></Wrapper>} />
    <Route path="social/employee-activities" element={<Wrapper><SocialEmployeeActivities /></Wrapper>} />
    <Route path="social/activity-history" element={<Wrapper><SocialActivityHistory /></Wrapper>} />
    <Route path="social/sync" element={<Wrapper><SocialSyncManagement /></Wrapper>} />
    <Route path="camera-tracking" element={<Navigate to="overview" replace />} />
    <Route path="camera-tracking/overview" element={<Wrapper><CameraTracking view="overview" /></Wrapper>} />
    <Route path="camera-tracking/cameras" element={<Wrapper><CameraTracking view="cameras" /></Wrapper>} />
    <Route path="subscriptions" element={<Wrapper><Subscriptions /></Wrapper>} />
    <Route path="subscriptions/create" element={<Wrapper><SubscriptionCreate /></Wrapper>} />
    <Route path="subscriptions/create/:clientId" element={<Wrapper><SubscriptionCreate /></Wrapper>} />
    <Route path="subscriptions/edit/:id" element={<Wrapper><SubscriptionCreate /></Wrapper>} />
    <Route path="pricing" element={<Wrapper><SubscriptionPricing /></Wrapper>} />
    <Route path="contracts" element={<Wrapper><Contracts /></Wrapper>} />
    <Route path="contracts/view/:id" element={<Wrapper><ContractView /></Wrapper>} />
    <Route path="support" element={<Wrapper><Support /></Wrapper>} />
    <Route path="support/create" element={<Wrapper><TicketCreate /></Wrapper>} />
    <Route path="support/edit/:id" element={<Wrapper><TicketCreate /></Wrapper>} />
    <Route path="support/view/:id" element={<Wrapper><TicketView /></Wrapper>} />
    <Route path="estimate-request" element={<Wrapper><EstimateRequest /></Wrapper>} />
    <Route path="estimate-request/dashboard" element={<Wrapper><EstimateRequestDashboard /></Wrapper>} />
    <Route path="knowledge-base" element={<Wrapper><KnowledgeBase /></Wrapper>} />
    <Route path="chat" element={<Wrapper><Chat /></Wrapper>} />
    {/* Bell > "View All Notifications": every saved notification (1 year), Load more */}
    <Route path="notifications" element={<Wrapper><NotificationsPage /></Wrapper>} />
    <Route path="time-tracking" element={<Wrapper><TimeTracking /></Wrapper>} />
    <Route path="utilities" element={<Wrapper><Utilities /></Wrapper>} />
    <Route path="reports" element={<Wrapper><Reports /></Wrapper>} />
    <Route path="faq" element={<Wrapper><FAQ /></Wrapper>} />
    <Route path="setup" element={<Wrapper><SetupSettings /></Wrapper>} />
    <Route path="proposals" element={<Wrapper><Proposals /></Wrapper>} />
    <Route path="proposals/dashboard" element={<Wrapper><ProposalsDashboard /></Wrapper>} />
    <Route path="proposals/create/:clientId?" element={<Wrapper><ProposalCreate /></Wrapper>} />
    <Route path="proposals/edit/:id" element={<Wrapper><ProposalCreate /></Wrapper>} />
    <Route path="estimates" element={<Wrapper><Estimates /></Wrapper>} />
    <Route path="estimates/dashboard" element={<Wrapper><EstimatesDashboard /></Wrapper>} />
    <Route path="estimates/create/:clientId?" element={<Wrapper><EstimateCreate /></Wrapper>} />
    <Route path="estimates/edit/:id" element={<Wrapper><EstimateCreate /></Wrapper>} />
    <Route path="payments" element={<Wrapper><Payments /></Wrapper>} />
    <Route path="payments/dashboard" element={<Wrapper><PaymentsDashboard /></Wrapper>} />
    <Route path="credit-notes" element={<Wrapper><CreditNotes /></Wrapper>} />
    <Route path="credit-notes/dashboard" element={<Wrapper><CreditNotesDashboard /></Wrapper>} />
    <Route path="expenses/dashboard" element={<Wrapper><ExpensesDashboard /></Wrapper>} />
    <Route path="purchases/dashboard" element={<Wrapper><PurchasesDashboard /></Wrapper>} />
    <Route path="purchase-orders/dashboard" element={<Wrapper><PurchaseOrdersDashboard /></Wrapper>} />
    <Route path="vendors/dashboard" element={<Wrapper><VendorsDashboard /></Wrapper>} />
    <Route path="items/dashboard" element={<Wrapper><ItemsDashboard /></Wrapper>} />
    <Route path="subscriptions/dashboard" element={<Wrapper><SubscriptionsDashboard /></Wrapper>} />
    <Route path="contracts/dashboard" element={<Wrapper><ContractsDashboard /></Wrapper>} />
    <Route path="support/dashboard" element={<Wrapper><SupportDashboard /></Wrapper>} />
    <Route path="meetings/dashboard" element={<Wrapper><MeetingsDashboard /></Wrapper>} />
    <Route path="goals/dashboard" element={<Wrapper><GoalsDashboard /></Wrapper>} />
    <Route path="credit-notes/create/:clientId?" element={<Wrapper><CreditNoteCreate /></Wrapper>} />
    <Route path="credit-notes/edit/:id" element={<Wrapper><CreditNoteCreate /></Wrapper>} />
    <Route path="items" element={<Wrapper><Items /></Wrapper>} />
    <Route path="media" element={<Wrapper><Media /></Wrapper>} />
    <Route path="bulk-export" element={<Wrapper><BulkExport /></Wrapper>} />
    <Route path="announcements" element={<Wrapper><Announcements /></Wrapper>} />
    <Route path="announcements/new" element={<Wrapper><AnnouncementCreate /></Wrapper>} />
    <Route path="announcements/edit/:id" element={<Wrapper><AnnouncementCreate /></Wrapper>} />
    <Route path="goals" element={<Wrapper><Goals /></Wrapper>} />
    <Route path="goals/new" element={<Wrapper><GoalCreate /></Wrapper>} />
    <Route path="goals/edit/:id" element={<Wrapper><GoalCreate /></Wrapper>} />
    <Route path="meetings" element={<Wrapper><Meetings /></Wrapper>} />
    <Route path="meetings/room/:roomId" element={<Wrapper><MeetingRoom /></Wrapper>} />
    <Route path="bookmarks" element={<Wrapper><Bookmarks /></Wrapper>} />
    <Route path="credentials" element={<Wrapper><Credentials /></Wrapper>} />
    <Route path="browser-analytics" element={<Wrapper><BrowserAnalytics /></Wrapper>} />
    <Route path="reports/master" element={<Wrapper><Reports /></Wrapper>} />
    <Route path="reports/sales" element={<Wrapper><ReportGate slug="sales" title="Sales Report"><ReportSales /></ReportGate></Wrapper>} />
    <Route path="reports/expenses" element={<Wrapper><ReportGate slug="expenses" title="Expenses Report"><ReportExpenses /></ReportGate></Wrapper>} />
    <Route path="reports/expenses-vs-income" element={<Wrapper><ReportGate slug="expenses-vs-income" title="Expenses vs Income report"><ReportExpensesVsIncome /></ReportGate></Wrapper>} />
    <Route path="reports/purchase" element={<Wrapper><ReportGate slug="purchase" title="Purchase Report"><ReportPurchase /></ReportGate></Wrapper>} />
    <Route path="reports/leads" element={<Wrapper><ReportGate slug="leads" title="Leads Report"><ReportLeads /></ReportGate></Wrapper>} />
    <Route path="reports/timesheets" element={<Wrapper><ReportGate slug="timesheets" title="Timesheets report"><ReportTimesheets /></ReportGate></Wrapper>} />
    <Route path="reports/kb-articles" element={<Wrapper><ReportGate slug="kb-articles" title="KB Articles report"><ReportKBArticles /></ReportGate></Wrapper>} />
    <Route path="reports/kb" element={<Wrapper><ReportGate slug="kb" title="KB Articles report"><ReportKBArticles /></ReportGate></Wrapper>} />
    <Route path="reports/project-work" element={<Wrapper><ReportGate slug="project-work" title="Project Work report"><ReportProjectWork /></ReportGate></Wrapper>} />
    <Route path="reports/staff-work" element={<Wrapper><ReportGate slug="staff-work" title="Staff Work report"><ReportStaffWork /></ReportGate></Wrapper>} />
    <Route path="reports/customer-work" element={<Wrapper><ReportGate slug="customer-work" title="Customer Work report"><ReportCustomerWork /></ReportGate></Wrapper>} />
    <Route path="reports/staff-performance" element={<Wrapper><ReportGate slug="staff-performance" title="Staff Performance"><StaffPerformance /></ReportGate></Wrapper>} />
    <Route path="setup/staff" element={<Wrapper><SetupStaff /></Wrapper>} />
    <Route path="setup/staff/new" element={<Wrapper><SetupStaffForm /></Wrapper>} />
    <Route path="setup/staff/:id" element={<Wrapper><SetupStaffForm /></Wrapper>} />
    <Route path="setup/customers/groups" element={<Wrapper><SetupCustomerGroups /></Wrapper>} />
    <Route path="setup/support/departments" element={<Wrapper><SetupSupportDepartments /></Wrapper>} />
    <Route path="setup/support/predefined-replies" element={<Wrapper><SetupPredefinedReplies /></Wrapper>} />
    <Route path="setup/support/ticket-priority" element={<Wrapper><SetupTicketPriority /></Wrapper>} />
    <Route path="setup/support/ticket-statuses" element={<Wrapper><SetupTicketStatuses /></Wrapper>} />
    <Route path="setup/support/services" element={<Wrapper><SetupServices /></Wrapper>} />
    <Route path="setup/support/spam-filters" element={<Wrapper><SetupSpamFilters /></Wrapper>} />
    <Route path="setup/leads/sources" element={<Wrapper><SetupLeadsSources /></Wrapper>} />
    <Route path="setup/leads/statuses" element={<Wrapper><SetupLeadsStatuses /></Wrapper>} />
    <Route path="setup/leads/email-integration" element={<Wrapper><SetupLeadsEmailIntegration /></Wrapper>} />
    <Route path="setup/leads/web-to-lead" element={<Wrapper><SetupLeadsWebToLead /></Wrapper>} />
    <Route path="setup/finance/tax-rates" element={<Wrapper><SetupTaxRates /></Wrapper>} />
    <Route path="setup/finance/currencies" element={<Wrapper><SetupCurrencies /></Wrapper>} />
    <Route path="setup/finance/payment-modes" element={<Wrapper><SetupPaymentModes /></Wrapper>} />
    <Route path="setup/finance/expense-categories" element={<Wrapper><SetupExpensesCategories /></Wrapper>} />
    <Route path="setup/finance/bank-details" element={<Wrapper><SetupBankDetails /></Wrapper>} />
    <Route path="setup/contracts/contract-types" element={<Wrapper><SetupContractTypes /></Wrapper>} />
    <Route path="setup/estimate-request/statuses" element={<Wrapper><SetupEstimateStatus /></Wrapper>} />
    <Route path="setup/estimate-request/forms" element={<Wrapper><SetupEstimateRequestForms /></Wrapper>} />
    <Route path="setup/estimate-request/forms/:id/preview" element={<Wrapper><EstimateRequestFormPreview /></Wrapper>} />
    <Route path="setup/estimate-request/form-fields/new" element={<Wrapper><EstimateRequestFormBuilder /></Wrapper>} />
    <Route path="setup/estimate-request/form-fields/:id" element={<Wrapper><EstimateRequestFormBuilder /></Wrapper>} />
    <Route path="setup/modules" element={<Wrapper><SetupModules /></Wrapper>} />
    <Route path="setup/email-templates" element={<Wrapper><SetupEmailTemplates /></Wrapper>} />
    <Route path="setup/email-templates/:id" element={<Wrapper><EmailTemplateEdit /></Wrapper>} />
    <Route path="setup/custom-fields" element={<Wrapper><SetupCustomFields /></Wrapper>} />
    <Route path="setup/gdpr" element={<Wrapper><SetupGDPR /></Wrapper>} />
    <Route path="setup/roles" element={<Wrapper><SetupRoles /></Wrapper>} />
    <Route path="setup/theme" element={<Wrapper><SetupThemeStyle /></Wrapper>} />
    <Route path="setup/crm-agent-logs" element={<Wrapper><SetupFuerteAILogs /></Wrapper>} />
    {/* Old URL from before the CRM Agent rename — keeps saved bookmarks working */}
    <Route path="setup/fuerte-ai-logs" element={<Navigate to="../crm-agent-logs" relative="path" replace />} />
    <Route path="setup/settings" element={<Wrapper><SetupSettings /></Wrapper>} />
    <Route path="setup/help" element={<Wrapper><SetupHelp /></Wrapper>} />
    <Route path="setup/mainsidebar" element={<Wrapper><SetupMainSidebar /></Wrapper>} />
    <Route path="setup/quotation-types" element={<Wrapper><SetupQuotationTypes /></Wrapper>} />
  </>
);

const MainApp = () => {
  const { loading } = usePermissionContext();

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-background relative overflow-hidden">
        {/* Animated Background Gradients */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute top-1/4 left-1/3 w-[300px] h-[300px] bg-primary/10 rounded-full blur-[100px] animate-pulse delay-700" />
        
        <div className="relative flex flex-col items-center animate-in fade-in zoom-in duration-1000">
          {/* Logo Container with Glassmorphism */}
          <div className="relative group mb-8">
            {/* Outer Rotating/Breathing Rings */}
            <div className="absolute -inset-4 bg-gradient-to-tr from-primary/20 via-primary/40 to-primary/20 rounded-2xl blur-md opacity-20 group-hover:opacity-40 transition duration-1000 animate-pulse" />
            <div className="absolute -inset-1 border border-primary/20 rounded-2xl animate-[spin_10s_linear_infinite]" />
            <div className="absolute -inset-2 border border-primary/10 rounded-2xl animate-[spin_15s_linear_reverse_infinite]" />
            
            {/* Central Logo Box */}
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-card border border-border/50 shadow-2xl backdrop-blur-xl transition-transform duration-500 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent" />
              <span className="relative text-primary font-bold text-3xl tracking-tighter drop-shadow-sm">
                C
              </span>
            </div>
          </div>

          {/* Loading Text & Progress */}
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-1 w-1 rounded-full bg-primary/40 animate-bounce"
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </div>
              <span className="text-[10px] font-bold tracking-[0.3em] uppercase text-primary/60 animate-pulse">
                {tr("System Initializing")}
              </span>
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-1 w-1 rounded-full bg-primary/40 animate-bounce"
                    style={{ animationDelay: `${(2 - i) * 150}ms` }}
                  />
                ))}
              </div>
            </div>
            
            {/* Sleek Progress Track */}
            <div className="w-48 h-[2px] bg-muted relative rounded-full overflow-hidden">
              <div className="absolute top-0 left-0 h-full w-1/3 bg-gradient-to-r from-transparent via-primary to-transparent animate-[shimmer_2s_infinite]" />
            </div>
          </div>
        </div>
        
        {/* Footer Branding */}
        <div className="absolute bottom-12 left-0 right-0 flex justify-center animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-500">
          <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground/40 font-semibold">
            {tr("Enterprise Management v2.0")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <CssAreaSync />
      <TourContinuation />
      <PendingTasksLogoutDialog />
      <WorkStartPrompt />
      <WorkLogoutDialog />
      <Routes>
        {/* Root → smart redirect based on who is logged in */}
        <Route path="/" element={<SmartRoot />} />

        {/* Public landing page — pricing plans + self-service signup.
            Not shown on white-labeled instances (no self-signup). */}
        <Route
          path="/welcome"
          element={isWhiteLabelHost() && !allowsSignup() ? <Navigate to="/admin/login" replace /> : <LandingPage />}
        />
        <Route
          path="/modules"
          element={
            <Suspense
              fallback={
                <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300 text-sm">
                  {tr("Loading 3D Modules...")}
                </div>
              }
            >
              <Modules3DLanding />
            </Suspense>
          }
        />

        {/* Client Side Routes */}
        <Route path="/client/login" element={<ClientLogin />} />
        <Route element={<ClientLayout />}>
          <Route path="/dashboard" element={<ClientDashboard />} />
          <Route path="/projects" element={<ClientProjects />} />
          <Route path="/invoices" element={<ClientInvoices />} />
          <Route path="/contracts" element={<ClientContracts />} />
          <Route path="/estimates" element={<ClientEstimates />} />
          <Route path="/proposals" element={<ClientProposals />} />
          <Route path="/support" element={<ClientSupport />} />
          <Route path="/knowledge-base" element={<ClientKnowledgeBase />} />
        </Route>

        {/* Super Admin Routes — Active only on master SaaS platform. On dedicated company instances, redirect straight to /admin/login */}
        {isSuperAdminEnabled() ? (
          <>
            <Route path="/super-admin/login" element={<PublicRoute><Login /></PublicRoute>} />
            <Route path="/super-admin" element={<SuperAdminProtectedRoute><SuperAdminLayout /></SuperAdminProtectedRoute>}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<SuperAdminDashboard />} />
              <Route path="companies" element={<SuperAdminCompanies />} />
              <Route path="plans" element={<SuperAdminPlans />} />
              <Route path="billing" element={<SuperAdminBilling />} />
              <Route path="alerts" element={<SuperAdminAlerts />} />
              <Route path="profile" element={<SuperAdminProfile />} />
              <Route path="settings" element={<SuperAdminSettings />} />
              <Route path="server-analytics" element={<SuperAdminServerAnalytics />} />
              <Route path="server-analytics/:id" element={<SuperAdminServerDetails />} />
              <Route path="server-health" element={<SuperAdminServerHealth />} />
            </Route>
          </>
        ) : (
          <>
            <Route path="/super-admin" element={<Navigate to="/admin/login" replace />} />
            <Route path="/super-admin/*" element={<Navigate to="/admin/login" replace />} />
          </>
        )}

        {/* Admin Side Routes */}
        
        {/* Staff Side Routes */}
        <Route path="/staff">
          <Route path="login" element={<PublicRoute><StaffLogin /></PublicRoute>} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          {renderCommonRoutes(StaffProtectedRoute)}
        </Route>

        <Route path="/admin">
          {/* Public-only: redirects to dashboard if already logged in */}
          <Route path="login" element={<PublicRoute><Login /></PublicRoute>} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          {/* Protected: redirects to login if not authenticated */}
          {renderCommonRoutes(AdminProtectedRoute)}
          
          {/* Setup sub-routes */}
        </Route>

        {/* HRMS Module — mounted under /admin and /staff like every other module (renderCommonRoutes above),
            so sidebar links resolve through the same getUrl() basePath rewrite instead of a separate bare prefix. */}
        <Route path="/admin/hrms/*" element={<AuthProtectedRoute><HRMSEntry /></AuthProtectedRoute>} />
        <Route path="/staff/hrms/*" element={<AuthProtectedRoute><HRMSEntry /></AuthProtectedRoute>} />

        <Route path="/forms/quote/:id" element={<PublicForm />} />
        <Route path="/session-expired" element={<SessionExpired />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
};

import { ThemeStyleProvider } from "@/context/ThemeContext";
import { SettingsProvider } from "@/context/SettingsContext";
import { NotificationProvider } from "@/context/NotificationContext";
import { CallProvider } from "@/context/CallContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { LanguageRoot } from "@/i18n/LanguageRoot";
import { tr } from "@/lib/i18nText";

const App = () => (
  <QueryClientProvider client={queryClient}>
    <PermissionProvider>
      <SettingsProvider>
        <CurrencyProvider>
          <ThemeStyleProvider>
            <NotificationProvider>
              {/* Chat voice/video calls: incoming-call popup + call window on every page */}
              <CallProvider>
                {/* Work-day timer + task timer (top bar), kept on the server */}
                <WorkTimerProvider>
                  <TooltipProvider>
                    <Toaster />
                    <Sonner />
                    {/* Redraws the screens in the new language when it changes */}
                    <LanguageRoot>
                      <MainApp />
                    </LanguageRoot>
                  </TooltipProvider>
                </WorkTimerProvider>
              </CallProvider>
            </NotificationProvider>
          </ThemeStyleProvider>
        </CurrencyProvider>
      </SettingsProvider>
    </PermissionProvider>
  </QueryClientProvider>
);

export default App;
