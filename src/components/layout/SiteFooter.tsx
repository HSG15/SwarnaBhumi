import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t border-ivory-300 bg-ivory-100 mt-20">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="space-y-3 md:col-span-6">
            <div className="font-serif text-xl font-semibold tracking-[-0.01em] text-bhumi-900">
              swarna<span className="text-swarna-700">bhumi</span>.
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground max-w-lg">
              Gold and real estate decisions, made clearer across Odisha. Piloting in Talcher &amp;
              Angul, expanding to Bhubaneswar, Cuttack, Sambalpur &amp; Rourkela.
            </p>
            <div className="mt-4 flex items-start gap-2.5 rounded-md border border-ivory-300 bg-card/80 p-3.5 text-[11px] leading-relaxed text-muted-foreground">
              <ShieldAlert className="h-4 w-4 shrink-0 text-swarna-700 mt-0.5" />
              <span>
                <strong className="text-foreground">Brokerage &amp; Verification Notice:</strong>{" "}
                SwarnaBhumi is a discovery and brokerage facilitator—never the jewellery
                manufacturer, property owner, or legal seller. Gold prices shown are indicative
                estimates; final GST invoices are issued by the jeweller. Property document reviews
                do not replace independent legal title due diligence or official ORERA/BIS
                verification. No real online customer payments are collected in MVP.
              </span>
            </div>
          </div>

          <div className="space-y-2.5 text-sm md:col-span-3">
            <h5 className="eyebrow-label text-bhumi-900">Verticals &amp; Tools</h5>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <Link href="/swarna" className="hover:text-bhumi-900 transition-colors">
                  Swarna Gold &amp; Jewellery
                </Link>
              </li>
              <li>
                <Link href="/bhumi" className="hover:text-bhumi-900 transition-colors">
                  Bhumi Land &amp; Real Estate
                </Link>
              </li>
              <li>
                <Link href="/compare" className="hover:text-bhumi-900 transition-colors">
                  Side-by-Side Comparison
                </Link>
              </li>
              <li>
                <Link href="/support" className="hover:text-bhumi-900 transition-colors">
                  Customer Support Desk
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm md:col-span-3">
            <h5 className="eyebrow-label text-bhumi-900">Brokerage Portals</h5>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <Link href="/dashboard/customer" className="hover:text-bhumi-900 transition-colors">
                  Customer Dashboard
                </Link>
              </li>
              <li>
                <Link href="/partner/apply" className="hover:text-bhumi-900 transition-colors">
                  Partner Onboarding
                </Link>
              </li>
              <li>
                <Link href="/dashboard/partner" className="hover:text-bhumi-900 transition-colors">
                  Partner Hub
                </Link>
              </li>
              <li>
                <Link href="/dashboard/sales" className="hover:text-bhumi-900 transition-colors">
                  Sales Rep CRM
                </Link>
              </li>
              <li>
                <Link href="/dashboard/manager" className="hover:text-bhumi-900 transition-colors">
                  Area Manager Ops
                </Link>
              </li>
              <li>
                <Link href="/dashboard/admin" className="hover:text-bhumi-900 transition-colors">
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-ivory-300 pt-6 flex flex-col sm:flex-row justify-between items-center gap-2 text-[11px] text-muted-foreground">
          <span>&copy; 2026 SwarnaBhumi (Odisha). Zero-Cost Open-Source Platform.</span>
          <span>Mapping powered by OpenStreetMap &copy; OpenStreetMap contributors</span>
        </div>
      </div>
    </footer>
  );
}
