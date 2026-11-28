"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Building2,
  Coins,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Scale,
  ShieldCheck,
  UserCircle2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SessionUser } from "@/lib/types/domain";
import { cn } from "@/lib/utils";

function getDashboardRouteForUser(user: SessionUser): { href: string; label: string } {
  if (user.roles.includes("admin")) return { href: "/dashboard/admin", label: "Admin Console" };
  if (user.roles.includes("area_manager"))
    return { href: "/dashboard/manager", label: "Area Ops" };
  if (user.roles.includes("sales_rep"))
    return { href: "/dashboard/sales", label: "Sales CRM" };
  if (user.roles.includes("gold_partner") || user.roles.includes("property_partner"))
    return { href: "/dashboard/partner", label: "Partner Hub" };
  return { href: "/dashboard/customer", label: "My Enquiries" };
}

export function SiteHeader({ initialUser }: { initialUser: SessionUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/");
    router.refresh();
  }

  const navItems = [
    { href: "/", label: "Home" },
    { href: "/swarna", label: "Swarna (Gold)", icon: Coins },
    { href: "/bhumi", label: "Bhumi (Real Estate)", icon: Building2 },
    { href: "/compare", label: "Compare", icon: Scale },
    { href: "/partner/apply", label: "Partner With Us", icon: ShieldCheck },
  ];

  const dash = user ? getDashboardRouteForUser(user) : null;

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-swarna-500 to-bhumi-600 text-white font-bold text-sm shadow-sm">
            SB
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-foreground leading-none">
              Swarna<span className="text-bhumi-600">Bhumi</span>
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground mt-0.5">
              Odisha Gold &amp; Realty Brokerage
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
          {navItems.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          {user && dash ? (
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={dash.href}>
                  <LayoutDashboard className="h-4 w-4" />
                  {dash.label}
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/customer">
                  <UserCircle2 className="h-4 w-4" />
                  <span className="max-w-[120px] truncate">{user.fullName.split(" ")[0]}</span>
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={handleLogout} title="Sign out">
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/login">
                  <LogIn className="h-4 w-4" />
                  Sign In
                </Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/register">Create Account</Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden rounded-md p-2 text-foreground hover:bg-muted"
          aria-label="Toggle Menu"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t bg-card px-4 py-4 md:hidden space-y-2">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 border-t flex flex-col gap-2">
            {user && dash ? (
              <>
                <Button asChild size="sm" onClick={() => setMobileOpen(false)}>
                  <Link href={dash.href}>{dash.label}</Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMobileOpen(false);
                    void handleLogout();
                  }}
                >
                  Sign Out ({user.fullName.split(" ")[0]})
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="outline" size="sm" onClick={() => setMobileOpen(false)}>
                  <Link href="/login">Sign In</Link>
                </Button>
                <Button asChild size="sm" onClick={() => setMobileOpen(false)}>
                  <Link href="/register">Create Account</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
