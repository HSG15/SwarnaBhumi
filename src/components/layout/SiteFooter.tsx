import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t bg-card mt-16">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="space-y-2 md:col-span-2">
            <h4 className="text-base font-bold">SwarnaBhumi Brokerage Platform</h4>
            <p className="text-xs leading-relaxed text-muted-foreground max-w-xl">
              Odisha-focused discovery, comparison, and assisted brokerage platform for verified
              jewellery shops (Swarna) and real estate properties (Bhumi). Initial pilot active in
              Talcher &amp; Angul, expanding to Bhubaneswar, Cuttack, Sambalpur &amp; Rourkela.
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <span>
                <strong>Brokerage &amp; Verification Notice:</strong> SwarnaBhumi is a facilitator and
                is not the jewellery manufacturer, property owner, or legal seller. Gold prices shown
                are indicative estimates; final GST invoices are issued by the jeweller. Property
                document reviews do not replace independent legal title due diligence or official
                ORERA/BIS verification. No real online customer payments are collected in MVP.
              </span>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <h5 className="font-semibold">Verticals</h5>
            <ul className="space-y-1.5 text-muted-foreground">
              <li>
                <Link href="/swarna" className="hover:text-foreground">
                  Swarna Gold &amp; Jewellery
                </Link>
              </li>
              <li>
                <Link href="/bhumi" className="hover:text-foreground">
                  Bhumi Land &amp; Real Estate
                </Link>
              </li>
              <li>
                <Link href="/compare" className="hover:text-foreground">
                  Compare Products &amp; Properties
                </Link>
              </li>
              <li>
                <Link href="/support" className="hover:text-foreground">
                  Customer Support
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2 text-sm">
            <h5 className="font-semibold">Portals</h5>
            <ul className="space-y-1.5 text-muted-foreground">
              <li>
                <Link href="/dashboard/customer" className="hover:text-foreground">
                  Customer Dashboard
                </Link>
              </li>
              <li>
                <Link href="/partner/apply" className="hover:text-foreground">
                  Partner Onboarding
                </Link>
              </li>
              <li>
                <Link href="/dashboard/partner" className="hover:text-foreground">
                  Partner Portal
                </Link>
              </li>
              <li>
                <Link href="/dashboard/sales" className="hover:text-foreground">
                  Sales Rep CRM
                </Link>
              </li>
              <li>
                <Link href="/dashboard/admin" className="hover:text-foreground">
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t pt-5 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs text-muted-foreground">
          <span>&copy; 2026 SwarnaBhumi Marketplace (Odisha). Zero-Cost Open-Source MVP.</span>
          <span>OpenStreetMap data &copy; OpenStreetMap contributors</span>
        </div>
      </div>
    </footer>
  );
}
