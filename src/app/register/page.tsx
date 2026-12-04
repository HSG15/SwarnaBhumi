"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, MailCheck, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { OtpInput } from "@/components/ui/otp-input";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"form" | "verify_otp">("form");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [preferredCityId, setPreferredCityId] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [otpToken, setOtpToken] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [cities, setCities] = useState<Array<{ id: string; name: string; district_name: string }>>(
    []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/geography")
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) setCities(res.data.cities ?? []);
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedTerms) {
      setError("Please agree to the Terms of Use and Privacy Policy.");
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone: phone || undefined,
          password,
          preferredCityId: preferredCityId || null,
          acceptedTerms: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.details?.retryAfterSeconds) {
          setCooldown(Number(data.details.retryAfterSeconds));
        }
        throw new Error(data.error || "Registration failed.");
      }

      if (data.data.requiresOtpVerification) {
        setCooldown(Number(data.data.cooldownSeconds ?? 60));
        setInfo("An 8-digit verification OTP has been dispatched via Brevo SMTP to your inbox.");
        setStep("verify_otp");
        return;
      }

      router.push("/dashboard/customer");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6,10}$/.test(otpToken.trim())) {
      setError("Please enter the complete 8-digit verification code from your email.");
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          token: otpToken.trim(),
          type: "signup",
          fullName,
          phone: phone || undefined,
          preferredCityId: preferredCityId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "OTP verification failed.");
      }
      router.push("/dashboard/customer");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendSignupOtp() {
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/otp/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, type: "signup" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.details?.retryAfterSeconds) {
          setCooldown(Number(data.details.retryAfterSeconds));
        }
        throw new Error(data.error || "Unable to resend OTP.");
      }
      setCooldown(Number(data.data?.cooldownSeconds ?? 60));
      setInfo("A new 8-digit confirmation OTP has been sent to your email.");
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
          <span className="eyebrow-label">Customer Membership</span>
          <h1 className="font-editorial text-4xl font-semibold text-bhumi-900">
            Begin with clarity.
          </h1>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              {step === "form" ? (
                <>
                  <UserPlus className="h-5 w-5 text-bhumi-600" />
                  Create Customer Account
                </>
              ) : (
                <>
                  <MailCheck className="h-5 w-5 text-swarna-700" />
                  Verify Your Email
                </>
              )}
            </CardTitle>
            <CardDescription>
              {step === "form"
                ? "Save favourites, compare listings, and track enquiries, visits, and bookings."
                : `Enter the 8-digit OTP code sent to ${email} to activate your account.`}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {step === "form" ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="fullName">Full Name</Label>
                  <Input
                    id="fullName"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ananya Mohapatra"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ananya@example.com"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-9876543210"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label htmlFor="city">Preferred Odisha City</Label>
                  <Select
                    id="city"
                    value={preferredCityId}
                    onChange={(e) => setPreferredCityId(e.target.value)}
                    className="mt-1.5"
                  >
                    <option value="">Select city (optional)</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.district_name})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="password">Password (min 8 characters)</Label>
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create strong password"
                    className="mt-1.5"
                  />
                </div>
                <label className="flex items-start gap-2.5 cursor-pointer pt-1 text-xs leading-relaxed text-foreground/85 select-none">
                  <input
                    id="acceptedTerms"
                    type="checkbox"
                    required
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded-[3px] border border-input accent-bhumi-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bhumi-600 cursor-pointer shrink-0"
                  />
                  <span>
                    I agree to the{" "}
                    <Link
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-bhumi-700 underline underline-offset-2 hover:text-bhumi-900"
                    >
                      Terms of Use
                    </Link>{" "}
                    and{" "}
                    <Link
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-bhumi-700 underline underline-offset-2 hover:text-bhumi-900"
                    >
                      Privacy Policy
                    </Link>
                  </span>
                </label>
                {error && (
                  <p className="rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={loading} className="w-full">
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Account
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signupOtpToken" className="block text-center">
                    8-Digit Email Verification OTP
                  </Label>
                  <OtpInput
                    id="signupOtpToken"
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
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Verify Email &amp; Continue
                </Button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setStep("form")}
                    className="text-muted-foreground hover:text-bhumi-900"
                  >
                    Back to signup form
                  </button>
                  <button
                    type="button"
                    disabled={cooldown > 0 || loading}
                    onClick={handleResendSignupOtp}
                    className="font-medium text-bhumi-700 disabled:opacity-50"
                  >
                    {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                  </button>
                </div>
              </form>
            )}

            <p className="mt-5 text-center text-sm text-muted-foreground">
              Already registered?{" "}
              <Link href="/login" className="text-bhumi-700 font-medium hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
