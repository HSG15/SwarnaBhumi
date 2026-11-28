"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

const DEV_ACCOUNTS = [
  { label: "Customer (Talcher)", email: "customer@swarnabhumi.dev", role: "customer" },
  { label: "Gold Partner (Kalinga)", email: "partner.gold@swarnabhumi.dev", role: "gold_partner" },
  { label: "Property Partner (Mahanadi)", email: "partner.bhumi@swarnabhumi.dev", role: "property_partner" },
  { label: "Sales Rep (Talcher)", email: "rep.talcher@swarnabhumi.dev", role: "sales_rep" },
  { label: "Area Manager (Angul)", email: "manager.angul@swarnabhumi.dev", role: "area_manager" },
  { label: "Platform Admin", email: "admin@swarnabhumi.dev", role: "admin" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showDevHint = process.env.NEXT_PUBLIC_SHOW_DEV_SEED_HINT !== "false";

  async function doLogin(targetEmail: string, targetPassword: string) {
    setLoading(true);
    setError(null);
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
      if (roles.includes("admin")) router.push("/dashboard/admin");
      else if (roles.includes("area_manager")) router.push("/dashboard/manager");
      else if (roles.includes("sales_rep")) router.push("/dashboard/sales");
      else if (roles.includes("gold_partner") || roles.includes("property_partner"))
        router.push("/dashboard/partner");
      else router.push("/dashboard/customer");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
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
              Access your customer enquiries, partner hub, sales CRM, or admin operations.
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                <Label htmlFor="password">Password</Label>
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
            <p className="mt-5 text-center text-sm text-muted-foreground">
              New to SwarnaBhumi?{" "}
              <Link href="/register" className="text-bhumi-700 font-medium hover:underline inline-flex items-center gap-0.5">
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
