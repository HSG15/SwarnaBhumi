"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, LayoutDashboard, LogOut, Menu, UserCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SessionUser } from "@/lib/types/domain";
import { cn } from "@/lib/utils";

function getDashboardRouteForUser(user: SessionUser): { href: string; label: string } {
  if (user.roles.includes("admin")) return { href: "/dashboard/admin", label: "Admin Console" };
  if (user.roles.includes("swarna_admin"))
    return { href: "/dashboard/swarna-admin", label: "Swarna Admin" };
  if (user.roles.includes("bhumi_admin"))
    return { href: "/dashboard/bhumi-admin", label: "Bhumi Admin" };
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
    { href: "/swarna", label: "Swarna" },
    { href: "/bhumi", label: "Bhumi" },
    { href: "/compare", label: "Compare" },
  ];

  const mobileNavItems = [
    ...navItems,
    { href: "/partner/apply", label: "Partner With Us" },
  ];

  const dash = user ? getDashboardRouteForUser(user) : null;

  return (
    <header className="sticky top-0 z-40 border-b border-ivory-300/90 bg-card/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-2.5">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-swarna-400/75 bg-ivory-50 transition-colors group-hover:border-swarna-600">
            <span className="font-serif text-base font-semibold tracking-tight text-bhumi-700">
              SB
            </span>
          </div>
          <div>
            <span className="block font-sans text-lg font-bold tracking-tight text-bhumi-900 leading-none">
              Swarna<span className="text-swarna-700">Bhumi</span>
            </span>
            <span className="block text-[10px] font-medium text-muted-foreground mt-0.5">
              Odisha Gold &amp; Realty
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
          {navItems.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "text-bhumi-900 font-semibold"
                    : "text-foreground/75 hover:text-bhumi-900"
                )}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-swarna-500" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          {user && dash ? (
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={dash.href}>
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  {dash.label}
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/customer">
                  <UserCircle2 className="h-3.5 w-3.5" />
                  <span className="max-w-[110px] truncate">{user.fullName.split(" ")[0]}</span>
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={handleLogout} title="Sign out">
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/register"
                className="px-2.5 py-1.5 text-sm font-medium text-foreground/75 hover:text-bhumi-900 transition-colors"
              >
                Register
              </Link>
              <Button size="sm" asChild className="px-4">
                <Link href="/login">
                  Login
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden rounded-[4px] p-2 text-foreground hover:bg-ivory-200"
          aria-label="Toggle Menu"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-ivory-300 bg-ivory-50 px-4 py-4 md:hidden space-y-1.5">
          {mobileNavItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block rounded-[4px] px-3 py-2.5 text-sm font-medium text-foreground hover:bg-ivory-200"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 border-t border-ivory-300 flex flex-col gap-2">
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
                  <Link href="/register">Create Account</Link>
                </Button>
                <Button asChild size="sm" onClick={() => setMobileOpen(false)}>
                  <Link href="/login">
                    Login
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
