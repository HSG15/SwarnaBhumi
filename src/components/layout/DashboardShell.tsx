import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  actions?: React.ReactNode;
  quickLinks?: Array<{ href: string; label: string; active?: boolean }>;
  children: React.ReactNode;
}

export function DashboardShell({
  eyebrow,
  title,
  subtitle,
  badgeText,
  actions,
  quickLinks,
  children,
}: DashboardShellProps) {
  return (
    <div className="min-h-[calc(100vh-5rem)] bg-ivory-50/70">
      <div className="border-b border-ivory-300 bg-ivory-100/85">
        <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <span className="h-[1px] w-6 bg-swarna-500" />
                <span className="eyebrow-label">{eyebrow}</span>
                {badgeText && (
                  <span className="rounded-[3px] border border-ivory-300 bg-card px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-bhumi-700">
                    {badgeText}
                  </span>
                )}
              </div>
              <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-bhumi-900">
                {title}
              </h1>
              <p className="text-sm text-muted-foreground max-w-2xl">{subtitle}</p>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>

          {quickLinks && quickLinks.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-ivory-300/70 pt-4">
              {quickLinks.map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors",
                    lnk.active
                      ? "border-bhumi-700 bg-bhumi-700 text-ivory-50"
                      : "border-ivory-300 bg-card text-foreground/80 hover:border-bhumi-700/40 hover:text-bhumi-900"
                  )}
                >
                  {lnk.label}
                  <ArrowUpRight className="h-3 w-3 opacity-70" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-7">{children}</div>
    </div>
  );
}
