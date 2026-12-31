import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Eye,
  EyeOff,
  Zap,
  ArrowRight,
  BarChart3,
  Users,
  CheckCircle2,
} from "lucide-react";

import { authService } from "@/api/services/auth.service";
import { toast } from "sonner";
import { usePermissionContext } from "@/context/PermissionContext";
import { useSettings } from "@/context/SettingsContext";
import { resolveImageUrl } from "@/lib/resolveImageUrl";
import { getLandingPath } from "@/lib/landingPath";
import { AlreadyLoggedInBanner } from "@/components/auth/AlreadyLoggedInBanner";
import { TwoFactorCodeForm } from "@/components/auth/TwoFactorCodeForm";
import { getDeviceInfo, getLoginLocation } from "@/hrms/utils/deviceId";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";
import { emailError } from "@/lib/validation";
import { FieldError } from "@/components/ui/field-error";

const features = [
  { icon: BarChart3, label: "Real-time Analytics" },
  { icon: Users, label: "Team Collaboration" },
  { icon: CheckCircle2, label: "Smart Task Management" },
];

const StaffLogin = () => {
  const navigate = useNavigate();
  const { setFromLoginResponse } = usePermissionContext();
  const { settings, refreshSettings } = useSettings();
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("admin");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [emailErr, setEmailErr] = useState("");
  const [password, setPassword] = useState("");
  const [logoLightError, setLogoLightError] = useState(false);
  const [logoDarkError, setLogoDarkError] = useState(false);
  const [stage, setStage] = useState<"credentials" | "otp">("credentials");

  const completeLogin = (response: any) => {
    toast.success(tr("Welcome back!"));
    setFromLoginResponse(response.user, response.permissions, response.plan_modules);
    // Reload settings with the new auth token so this tenant's own
    // branding (logo, favicon, company name) applies immediately
    refreshSettings();
    // Staff login always targets /staff — the route guard handles misdirected admins
    navigate(getLandingPath(response.user, response.permissions, true));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = emailError(email);
    setEmailErr(err);
    if (err) {
      document.getElementById("email")?.focus();
      return;
    }
    setLoading(true);
    try {
      const deviceInfo = await getDeviceInfo();
      const location = await getLoginLocation();
      const response = await authService.login({ email, password, deviceId: deviceInfo.deviceId, deviceInfo, ...(location ? { location } : {}) });
      // The backend alone decides whether 2FA is required for this staff
      // member (based on their tenant) — the frontend only reacts to it.
      if (response.two_factor_auth_enabled) {
        setStage("otp");
        toast.info(response.message || "A verification code has been sent to your email.");
      } else {
        completeLogin(response);
      }
    } catch (error: any) {
      if (error.response?.data?.devicePending) {
        toast.info(error.message);
      } else {
        toast.error(error.message || "Invalid credentials. Please try again.");
      }
      console.error("Login error:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (code: string) => {
    setLoading(true);
    try {
      const response = await authService.verify2FA({ email, code });
      completeLogin(response);
    } catch (error: any) {
      toast.error(error.message || "Invalid or expired code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setLoading(true);
    try {
      const response = await authService.login({ email, password });
      toast.info(response.message || "A new verification code has been sent to your email.");
    } catch (error: any) {
      toast.error(error.message || "Could not resend the code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      {/* Left Panel — Brand Side */}
      <div className="hidden lg:flex lg:w-[55%] relative flex-col justify-between overflow-hidden bg-gradient-to-br from-primary via-primary/90 to-primary/70 p-12 text-white">
        {/* Background decorative circles */}
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-white/5 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute top-1/2 left-1/3 h-64 w-64 rounded-full bg-white/5 blur-2xl" />

        {/* Logo */}
        <div className="relative z-10 flex items-center gap-3">
          {settings?.compLogoLight && !logoLightError ? (
            <img src={resolveImageUrl(settings.compLogoLight)} alt="Logo" className="h-10 w-auto object-contain" onError={() => setLogoLightError(true)} />
          ) : (
            <>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-primary font-extrabold text-lg shadow-lg">
                {settings?.companyName?.charAt(0) || "C"}
              </div>
              <span className="text-2xl font-bold tracking-tight">
                {settings?.companyName || "Trinetra TechnoWorld"}
              </span>
            </>
          )}
        </div>

        {/* Hero Text */}
        <div className="relative z-10 space-y-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <Zap className="h-3 w-3" />
              {tr("Powered by AI-driven insights")}
            </div>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight">
              {tr("Manage your team")}
              <br />
              <span className="text-white/80">{tr("like never before.")}</span>
            </h1>
            <p className="text-base text-white/70 max-w-sm leading-relaxed">
              {tr("The all-in-one CRM platform that helps you close more deals, retain customers, and grow your revenue.")}
            </p>
          </div>

          {/* Feature Badges */}
          <div className="flex flex-col gap-3">
            {features.map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm">
                  <Icon className="h-4 w-4 text-white" />
                </div>
                <span className="text-sm font-medium text-white/90">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Footer line */}
        <div className="relative z-10 border-t border-white/20 pt-6">
          <p className="text-sm text-white/70">
            {tr("Leads, sales, projects, tasks, HRMS and support — all in one CRM.")}
          </p>
          <p className="mt-2 text-xs text-white/40 font-medium">
            {tr("Follow every customer from the first enquiry to the final payment.")}
          </p>
        </div>
      </div>

      {/* Right Panel — Form Side */}
      <div className="flex w-full lg:w-[45%] flex-col items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm space-y-8">
          {/* Mobile logo */}
          <div className="flex lg:hidden items-center justify-center gap-2 mb-2">
            {settings?.compLogoDark && !logoDarkError ? (
              <img src={resolveImageUrl(settings.compLogoDark)} alt="Logo" className="h-9 w-auto object-contain" onError={() => setLogoDarkError(true)} />
            ) : (
              <>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-base">
                  {settings?.companyName?.charAt(0) || "C"}
                </div>
                <span className="text-xl font-bold">
                  {settings?.companyName || "Trinetra TechnoWorld"}
                </span>
              </>
            )}
          </div>

          {stage === "otp" ? (
            <TwoFactorCodeForm
              email={email}
              loading={loading}
              onVerify={handleVerify}
              onResend={handleResend}
              onBack={() => setStage("credentials")}
            />
          ) : (
            <>
              {/* Header */}
              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight text-foreground">
                  {tr("Staff Portal Login")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {tr("Sign in to access your staff dashboard")}
                </p>
              </div>

              <AlreadyLoggedInBanner />

              {/* Form */}
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                {/* Email */}
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-sm font-medium">
                    {tr("Email address")}
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder={tr("Enter Your Email")}
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); if (emailErr) setEmailErr(""); }}
                    aria-invalid={!!emailErr}
                    aria-describedby={emailErr ? "email-error" : undefined}
                    className={cn("h-10 bg-muted/40 border-border/60 focus-visible:bg-background transition-colors", emailErr && "border-destructive focus-visible:ring-destructive")}
                  />
                  <FieldError id="email-error" message={emailErr} />
                </div>

                {/* Password */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-sm font-medium">
                      {tr("Password")}
                    </Label>
                    <Link
                      to="/staff/forgot-password"
                      className="text-xs text-primary hover:text-primary/80 font-medium transition-colors"
                    >
                      {tr("Forgot password?")}
                    </Link>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      disableVoice
                      placeholder={tr("Enter Your Password")}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 pr-10 bg-muted/40 border-border/60 focus-visible:bg-background transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Submit */}
                <Button
                  type="submit"
                  className="w-full h-10 font-semibold gap-2 shadow-sm"
                  disabled={loading}
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg
                        className="animate-spin h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8v8H4z"
                        />
                      </svg>
                      {tr("Signing in...")}
                    </span>
                  ) : (
                    <>
                      {tr("Sign In")}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </>
          )}

          {/* Footer */}
        </div>
      </div>
    </div>
  );
};

export default StaffLogin;
