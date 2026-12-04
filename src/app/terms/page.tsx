import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Terms of Use | SwarnaBhumi",
  description:
    "Terms of Use governing customer accounts, discovery, comparison, and brokerage services on SwarnaBhumi.",
};

export default function TermsOfUsePage() {
  return (
    <div className="min-h-[calc(100vh-8rem)] bg-ivory-100/60 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6 rounded-xl border border-ivory-300 bg-card p-6 sm:p-10 shadow-sm">
        <div className="space-y-2 border-b border-ivory-300 pb-5">
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-bhumi-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Create Account
          </Link>
          <div className="flex items-center gap-2 text-swarna-700 pt-1">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold">SwarnaBhumi Platform Governance</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-bhumi-900">
            Terms of Use
          </h1>
          <p className="text-xs text-muted-foreground">Effective Date: December 2026 &middot; Odisha, India</p>
        </div>

        <div className="space-y-5 text-sm leading-relaxed text-foreground/85">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">1. Platform Role (Discovery &amp; Brokerage)</h2>
            <p>
              SwarnaBhumi is a discovery, comparison, and brokerage facilitation platform connecting customers
              with jewellery showrooms (Swarna) and property owners, builders, and agents (Bhumi) in Odisha.
              SwarnaBhumi does not manufacture jewellery, hold title to listed properties, or act as the legal
              merchant of record.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">2. Indicative Pricing &amp; Independent Verification</h2>
            <p>
              Gold rates, jewellery making-charge estimates, property per-sq.ft calculations, and document
              review status indicators are provided solely for transparent comparison. Final GST invoices,
              weight bills, BIS/HUID checks, title deeds, and official ORERA verification remain the direct
              responsibility of the transacting buyer and seller.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">3. Customer Accounts &amp; Acceptable Use</h2>
            <p>
              You agree to provide accurate contact details when registering, keep your password and one-time
              verification codes confidential, and submit genuine showroom, site-visit, or booking enquiries.
              Automated scraping, unauthorized privilege escalation, or submitting false enquiries is prohibited.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">4. Payments &amp; Reservations</h2>
            <p>
              SwarnaBhumi does not collect live online customer payments through the platform. Any token or
              purchase settlement is finalized directly with the verified seller or showroom against valid legal
              and tax documentation.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">5. Contact &amp; Updates</h2>
            <p>
              We may update these Terms of Use periodically. Questions regarding these terms can be raised
              through the{" "}
              <Link href="/support" className="font-medium text-bhumi-700 underline">
                Customer Support Desk
              </Link>{" "}
              or by reading our{" "}
              <Link href="/privacy" className="font-medium text-bhumi-700 underline">
                Privacy Policy
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
