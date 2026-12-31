// Small "Dashboard" button above a list that has a module dashboard
// (the sidebar opens the list; this opens its dashboard).
import { useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardUrlFor, portalUrl } from "@/lib/moduleDashboard";

export function ListDashboardButton() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const adminPath = pathname.replace(/^\/staff(?=\/)/, "/admin").replace(/\/+$/, "");
  const target = dashboardUrlFor(adminPath);
  // Only on the list itself, never on the dashboard (or a non-list tab like Quotations ?tab=approvals).
  if (!target || target === adminPath || /[?&]tab=(?!list\b)/.test(search)) return null;
  return (
    <div className="flex justify-end -mt-1 mb-2">
      <Button variant="outline" size="sm" className="h-7 px-2 gap-1 text-xs" onClick={() => navigate(portalUrl(target, pathname))}>
        <LayoutDashboard className="h-3.5 w-3.5" />
        Dashboard
      </Button>
    </div>
  );
}
