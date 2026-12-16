import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Building, Globe, Mail, Palette, Shield, Bell } from "lucide-react";
import { tr } from "@/lib/i18nText";

const Setup = () => {
  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold">{tr("Setup")}</h1>
          <p className="text-muted-foreground">{tr("Configure your CRM settings")}</p>
        </div>

        <Tabs defaultValue="general" className="space-y-4">
          <TabsList className="flex-wrap">
            <TabsTrigger value="general">{tr("General")}</TabsTrigger>
            <TabsTrigger value="company">{tr("Company")}</TabsTrigger>
            <TabsTrigger value="email">{tr("Email")}</TabsTrigger>
            <TabsTrigger value="security">{tr("Security")}</TabsTrigger>
            <TabsTrigger value="notifications">{tr("Notifications")}</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Globe className="h-4 w-4" />{tr("General Settings")}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>{tr("Application Name")}</Label><Input defaultValue="CRMPro" /></div>
                  <div className="space-y-2"><Label>{tr("Language")}</Label>
                    <Select defaultValue="en"><SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="en">{tr("English")}</SelectItem><SelectItem value="es">{tr("Spanish")}</SelectItem><SelectItem value="fr">{tr("French")}</SelectItem></SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>{tr("Timezone")}</Label>
                    <Select defaultValue="utc-8"><SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="utc-8">{tr("PST (UTC-8)")}</SelectItem><SelectItem value="utc-5">{tr("EST (UTC-5)")}</SelectItem><SelectItem value="utc">{tr("UTC")}</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label>{tr("Date Format")}</Label>
                    <Select defaultValue="mdy"><SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="mdy">{tr("MM/DD/YYYY")}</SelectItem><SelectItem value="dmy">{tr("DD/MM/YYYY")}</SelectItem><SelectItem value="ymd">{tr("YYYY-MM-DD")}</SelectItem></SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2"><Label>{tr("Currency")}</Label>
                  <Select defaultValue="usd"><SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="usd">{tr("USD ($)")}</SelectItem><SelectItem value="eur">{tr("EUR (€)")}</SelectItem><SelectItem value="gbp">{tr("GBP (£)")}</SelectItem><SelectItem value="inr">{tr("INR (₹)")}</SelectItem></SelectContent>
                  </Select>
                </div>
                <Button>{tr("Save Settings")}</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="company" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Building className="h-4 w-4" />{tr("Company Information")}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2"><Label>{tr("Company Name")}</Label><Input defaultValue="CRMPro Inc" /></div>
                <div className="space-y-2"><Label>{tr("Address")}</Label><Textarea defaultValue="123 Business Ave, San Francisco, CA 94102" /></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>{tr("Phone")}</Label><Input defaultValue="+1 555-0100" /></div>
                  <div className="space-y-2"><Label>{tr("Website")}</Label><Input defaultValue="https://crmpro.com" /></div>
                </div>
                <div className="space-y-2"><Label>{tr("Tax ID")}</Label><Input defaultValue="XX-XXXXXXX" /></div>
                <Button>{tr("Update Company")}</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="email" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Mail className="h-4 w-4" />{tr("Email Configuration")}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>{tr("SMTP Host")}</Label><Input placeholder={tr("smtp.example.com")} /></div>
                  <div className="space-y-2"><Label>{tr("SMTP Port")}</Label><Input placeholder="587" /></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>{tr("Username")}</Label><Input placeholder="user@example.com" /></div>
                  <div className="space-y-2"><Label>{tr("Password")}</Label><Input type="password" placeholder="••••••••" /></div>
                </div>
                <div className="space-y-2"><Label>{tr("From Email")}</Label><Input defaultValue="noreply@crmpro.com" /></div>
                <div className="flex items-center gap-2"><Switch defaultChecked /><Label>{tr("Enable SSL/TLS")}</Label></div>
                <Button>{tr("Save Email Settings")}</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="security" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4" />{tr("Security Settings")}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {[
                  { label: "Two-Factor Authentication", desc: "Require 2FA for all users", checked: true },
                  { label: "Session Timeout", desc: "Auto-logout after inactivity", checked: true },
                  { label: "IP Whitelisting", desc: "Restrict access to specific IPs", checked: false },
                  { label: "Audit Logging", desc: "Log all user actions", checked: true },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between">
                    <div><Label>{item.label}</Label><p className="text-xs text-muted-foreground">{item.desc}</p></div>
                    <Switch defaultChecked={item.checked} />
                  </div>
                ))}
                <Separator />
                <div className="space-y-2"><Label>{tr("Session Timeout (minutes)")}</Label><Input type="number" defaultValue="30" className="w-[120px]" /></div>
                <Button>{tr("Save Security Settings")}</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="notifications" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><Bell className="h-4 w-4" />{tr("Notification Settings")}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {[
                  { label: "New lead assigned", checked: true },
                  { label: "Invoice paid", checked: true },
                  { label: "Task overdue", checked: true },
                  { label: "New support ticket", checked: true },
                  { label: "Contract expiring", checked: false },
                  { label: "Weekly summary email", checked: true },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between">
                    <Label>{item.label}</Label>
                    <Switch defaultChecked={item.checked} />
                  </div>
                ))}
                <Button>{tr("Save Notification Settings")}</Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Setup;
