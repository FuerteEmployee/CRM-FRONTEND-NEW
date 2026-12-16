// Utilities > Credentials: every login / password of the company, its
// customers and projects in one place. Admins also get the company-wide log.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { KeyRound } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CredentialsPanel, CREDENTIAL_ACTION_LABEL } from "@/components/credentials/CredentialsPanel";
import { credentialService } from "@/api/services/credential.service";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18nText";

function CredentialActivity() {
  const { data: logs = [], isLoading } = useQuery<any[]>({
    queryKey: ["credential-logs", "all"],
    queryFn: () => credentialService.allLogs(500),
  });
  return (
    <div className="rounded-lg border border-border/50 bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{tr("When")}</TableHead>
            <TableHead>{tr("Who")}</TableHead>
            <TableHead>{tr("What")}</TableHead>
            <TableHead>{tr("Credential")}</TableHead>
            <TableHead>{tr("Details")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableEmpty colSpan={5}>{tr("Loading...")}</TableEmpty>
          ) : logs.length === 0 ? (
            <TableEmpty colSpan={5}>{tr("No activity yet.")}</TableEmpty>
          ) : (
            logs.map((l) => (
              <TableRow key={l._id}>
                <TableCell className="text-xs whitespace-nowrap">{format(new Date(l.createdAt), "dd MMM yyyy, hh:mm a")}</TableCell>
                <TableCell className="text-sm">{l.staff_name || "—"}</TableCell>
                <TableCell className="text-sm">{CREDENTIAL_ACTION_LABEL[l.action] || l.action}</TableCell>
                <TableCell className="text-sm font-medium">{l.title}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{l.details}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export default function Credentials() {
  const { isAdmin, user } = usePermissions();
  const admin = isAdmin || !!user?.is_superadmin;
  const [tab, setTab] = useState<"list" | "log">("list");

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in pb-10">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <KeyRound className="h-6 w-6 text-primary" /> {tr("Credentials")}
          </h1>
          <p className="text-muted-foreground text-sm font-medium">
            {tr("Logins and passwords for our company, customers and projects. Passwords are encrypted and every open / copy is logged.")}
          </p>
        </div>

        {admin && (
          <div className="flex gap-1 border-b border-border/50">
            {([["list", "Credentials"], ["log", "Activity log"]] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={cn(
                  "px-3 py-2 text-sm font-bold border-b-2 -mb-px",
                  tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <Card>
          <CardContent className="p-4">
            {tab === "log" && admin ? <CredentialActivity /> : <CredentialsPanel />}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
