"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { OtpInput } from "@/components/ui/otp-input";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<"request" | "verify_otp">("request");
  const [email, setEmail] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleSendReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.details?.retryAfterSeconds) {
          setCooldown(Number(data.details.retryAfterSeconds));
        }
        throw new Error(data.error || "Unable to request password reset.");
      }
      setCooldown(Number(data.data?.cooldownSeconds ?? 60));
      setInfo(data.data?.message);
      setStep("verify_otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset request failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCompleteReset(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6,10}$/.test(otpToken.trim())) {
      setError("Please enter the complete 8-digit recovery code from your email.");
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          token: otpToken.trim(),
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to update password.");
      }
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password update failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-ivory-100/70 px-4 py-14">
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center space-y-2">
          <span className="eyebrow-label">Account Recovery</span>
          <h1 className="font-editorial text-4xl font-semibold text-bhumi-900">
            Reset your password.
          </h1>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <KeyRound className="h-5 w-5 text-swarna-700" />
              {step === "request" ? "Forgot Password" : "Enter Recovery OTP & New Password"}
            </CardTitle>
            <CardDescription>
              {step === "request"
                ? "We will email an 8-digit recovery code and reset link via Supabase Auth & Brevo SMTP."
                : "Enter the 8-digit recovery code sent to your inbox, or open the reset link directly from your email."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {step === "request" ? (
              <form onSubmit={handleSendReset} className="space-y-4">
                <div>
                  <Label htmlFor="resetEmail">Registered Email Address</Label>
                  <Input
                    id="resetEmail"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5"
                  />
                </div>
                {error && (
                  <p className="rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={loading || cooldown > 0} className="w-full">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {cooldown > 0 ? `Please wait ${cooldown}s` : "Send Reset Instructions"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleCompleteReset} className="space-y-4">
                {info && (
                  <p className="rounded-[4px] border border-bhumi-200 bg-bhumi-50 px-3 py-2 text-xs text-bhumi-800">
                    {info}
                  </p>
                )}
                <div className="space-y-2">
                  <Label htmlFor="recoveryOtp" className="block text-center">
                    8-Digit Recovery Code
                  </Label>
                  <OtpInput
                    id="recoveryOtp"
                    value={otpToken}
                    onChange={setOtpToken}
                    length={8}
                    disabled={loading}
                    autoFocus
                  />
                </div>
                <div>
                  <Label htmlFor="newPassword">New Password (min 8 characters)</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="mt-1.5"
                  />
                </div>
                {error && (
                  <p className="rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={loading} className="w-full">
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Update Password
                </Button>
                <div className="flex justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setStep("request")}
                    className="text-muted-foreground hover:text-bhumi-900"
                  >
                    Try another email
                  </button>
                  <span className="text-muted-foreground">
                    {cooldown > 0 ? `Resend available in ${cooldown}s` : "Ready to resend"}
                  </span>
                </div>
              </form>
            )}

            <p className="mt-5 text-center text-sm">
              <Link
                href="/login"
                className="inline-flex items-center gap-1 text-bhumi-700 hover:underline font-medium"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
