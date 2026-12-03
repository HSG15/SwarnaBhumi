"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, KeyRound, Loader2, MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { OtpInput } from "@/components/ui/otp-input";

const DEV_ACCOUNTS = [
  { label: "Customer (Talcher)", email: "customer@swarnabhumi.dev", role: "customer" },
  { label: "Swarna Admin", email: "swarna.admin@swarnabhumi.dev", role: "swarna_admin" },
  { label: "Bhumi Admin", email: "bhumi.admin@swarnabhumi.dev", role: "bhumi_admin" },
  { label: "Gold Partner (Kalinga)", email: "partner.gold@swarnabhumi.dev", role: "gold_partner" },
  { label: "Property Partner (Mahanadi)", email: "partner.bhumi@swarnabhumi.dev", role: "property_partner" },
  { label: "Sales Rep (Talcher)", email: "rep.talcher@swarnabhumi.dev", role: "sales_rep" },
  { label: "Area Manager (Angul)", email: "manager.angul@swarnabhumi.dev", role: "area_manager" },
  { label: "Platform Admin", email: "admin@swarnabhumi.dev", role: "admin" },
];

function routeForRoles(roles: string[]): string {
  if (roles.includes("admin")) return "/dashboard/admin";
  if (roles.includes("swarna_admin")) return "/dashboard/swarna-admin";
  if (roles.includes("bhumi_admin")) return "/dashboard/bhumi-admin";
  if (roles.includes("area_manager")) return "/dashboard/manager";
  if (roles.includes("sales_rep")) return "/dashboard/sales";
  if (roles.includes("gold_partner") || roles.includes("property_partner")) {
    return "/dashboard/partner";
  }
  return "/dashboard/customer";
}

export default function LoginPage() {
  const router = useRouter();
  const [authTab, setAuthTab] = useState<"password" | "otp">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const showDevHint = process.env.NEXT_PUBLIC_SHOW_DEV_SEED_HINT !== "false";

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function doLogin(targetEmail: string, targetPassword: string) {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Sign in failed.");
      }
      const roles: string[] = data.data.user.roles ?? [];
      router.push(routeForRoles(roles));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendLoginOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, mode: "login" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.details?.retryAfterSeconds) {
          setCooldown(Number(data.details.retryAfterSeconds));
        }
        throw new Error(data.error || "Unable to send 8-digit OTP email.");
      }
      setOtpSent(true);
      setCooldown(Number(data.data?.cooldownSeconds ?? 60));
      setInfo(data.data?.message || "An 8-digit verification code has been emailed to you.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP request failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyLoginOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6,10}$/.test(otpToken.trim())) {
      setError("Please enter the complete 8-digit code from your email.");
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: otpToken.trim(), type: "email" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Invalid or expired OTP code.");
      }
      const roles: string[] = data.data.user.roles ?? [];
      router.push(routeForRoles(roles));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, type: "email" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.details?.retryAfterSeconds) {
          setCooldown(Number(data.details.retryAfterSeconds));
        }
        throw new Error(data.error || "Unable to resend OTP.");
      }
      setCooldown(Number(data.data?.cooldownSeconds ?? 60));
      setInfo("Fresh 8-digit verification code sent.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resend failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-ivory-100/70 px-4 py-14">
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center space-y-2">
          <span className="eyebrow-label">Secure Account Access</span>
          <h1 className="font-editorial text-4xl font-semibold text-bhumi-900">
            Welcome back to swarnabhumi.
          </h1>
        </div>

        <Card className="border-ivory-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <ShieldCheck className="h-5 w-5 text-swarna-700" />
              Sign In
            </CardTitle>
            <CardDescription>
              Sign in with password or 8-digit email OTP via Supabase Auth.
            </CardDescription>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                variant={authTab === "password" ? "default" : "outline"}
                onClick={() => {
                  setAuthTab("password");
                  setError(null);
                }}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Password
              </Button>
              <Button
                type="button"
                size="sm"
                variant={authTab === "otp" ? "swarna" : "outline"}
                onClick={() => {
                  setAuthTab("otp");
                  setError(null);
                }}
              >
                <MailCheck className="h-3.5 w-3.5" />
                Email OTP
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            {authTab === "password" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void doLogin(email, password);
                }}
                className="space-y-4"
              >
                <div>
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-medium text-bhumi-700 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <Input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="mt-1.5"
                  />
                </div>
                {error && (
                  <p className="rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={loading} className="w-full">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign In
                </Button>
              </form>
            ) : !otpSent ? (
              <form onSubmit={handleSendLoginOtp} className="space-y-4">
                <div>
                  <Label htmlFor="otpEmail">Registered Email Address</Label>
                  <Input
                    id="otpEmail"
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
                <Button type="submit" variant="swarna" disabled={loading} className="w-full">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send 8-Digit Email OTP
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  Enter the 8-digit code emailed to <strong className="text-foreground">{email}</strong>.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="loginOtpToken" className="block text-center">
                    8-Digit OTP Code
                  </Label>
                  <OtpInput
                    id="loginOtpToken"
                    value={otpToken}
                    onChange={setOtpToken}
                    length={8}
                    disabled={loading}
                    autoFocus
                  />
                </div>
                {info && (
                  <p className="rounded-[4px] border border-bhumi-200 bg-bhumi-50 px-3 py-2 text-xs text-bhumi-800">
                    {info}
                  </p>
                )}
                {error && (
                  <p className="rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={loading} className="w-full">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Verify &amp; Sign In
                </Button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpToken("");
                    }}
                    className="text-muted-foreground hover:text-bhumi-900"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={cooldown > 0 || loading}
                    onClick={handleResendOtp}
                    className="font-medium text-bhumi-700 disabled:opacity-50"
                  >
                    {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                  </button>
                </div>
              </form>
            )}

            <p className="mt-5 text-center text-sm text-muted-foreground">
              New to SwarnaBhumi?{" "}
              <Link
                href="/register"
                className="text-bhumi-700 font-medium hover:underline inline-flex items-center gap-0.5"
              >
                Register as Customer
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </p>
          </CardContent>
        </Card>

        {showDevHint && (
          <Card className="border-swarna-200 bg-swarna-50/75">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-bhumi-900">
                Development Seed Accounts (Local Dev Only)
              </CardTitle>
              <CardDescription className="text-xs text-swarna-900">
                Seed password: <code>SwarnaBhumi@Dev2026</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2">
              {DEV_ACCOUNTS.map((acc) => (
                <Button
                  key={acc.email}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-start text-xs h-auto py-2 px-2.5 bg-card"
                  onClick={() => {
                    setAuthTab("password");
                    setEmail(acc.email);
                    setPassword("SwarnaBhumi@Dev2026");
                  }}
                >
                  <span className="truncate">{acc.label}</span>
                </Button>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
