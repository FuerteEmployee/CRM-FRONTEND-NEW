import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Mail } from "lucide-react";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";
import { emailError } from "@/lib/validation";
import { FieldError } from "@/components/ui/field-error";

const ForgotPassword = () => {
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [emailErr, setEmailErr] = useState("");

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-xl mb-4">
            C
          </div>
          <h1 className="text-2xl font-bold text-foreground">{tr("Reset Password")}</h1>
          <p className="text-muted-foreground mt-1">{tr("Enter your email to receive a reset link")}</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            {submitted ? (
              <div className="text-center space-y-4 py-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                  <Mail className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="font-medium">{tr("Check your email")}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {tr("We've sent a password reset link to your email address.")}
                  </p>
                </div>
                <Link to="/">
                  <Button variant="outline" className="mt-2">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {tr("Back to Sign In")}
                  </Button>
                </Link>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const err = emailError(email);
                  setEmailErr(err);
                  if (err) {
                    document.getElementById("email")?.focus();
                    return;
                  }
                  setSubmitted(true);
                }}
                noValidate
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">{tr("Email address")}</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="john@company.com"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); if (emailErr) setEmailErr(""); }}
                    aria-invalid={!!emailErr}
                    aria-describedby={emailErr ? "email-error" : undefined}
                    className={cn(emailErr && "border-destructive focus-visible:ring-destructive")}
                  />
                  <FieldError id="email-error" message={emailErr} />
                </div>
                <Button type="submit" className="w-full">
                  {tr("Send Reset Link")}
                </Button>
                <div className="text-center">
                  <Link to="/" className="text-sm text-primary hover:underline inline-flex items-center gap-1">
                    <ArrowLeft className="h-3 w-3" />
                    {tr("Back to Sign In")}
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ForgotPassword;
