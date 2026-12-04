import Link from "next/link";
import { ArrowLeft, LockKeyhole } from "lucide-react";

export const metadata = {
  title: "Privacy Policy | SwarnaBhumi",
  description:
    "How SwarnaBhumi handles account details, email OTP authentication, enquiry routing, and privacy.",
};

export default function PrivacyPolicyPage() {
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
          <div className="flex items-center gap-2 text-bhumi-700 pt-1">
            <LockKeyhole className="h-5 w-5" />
            <span className="text-xs font-semibold">Data Protection &amp; Privacy</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-bhumi-900">
            Privacy Policy
          </h1>
          <p className="text-xs text-muted-foreground">Effective Date: December 2026 &middot; Odisha, India</p>
        </div>

        <div className="space-y-5 text-sm leading-relaxed text-foreground/85">
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">1. Information We Collect</h2>
            <p>
              When you register on SwarnaBhumi or submit an enquiry, we collect your full name, email address,
              phone number, preferred Odisha city, and the property or jewellery requirements you share with us.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">2. Authentication &amp; Transactional Emails</h2>
            <p>
              Account verification codes (OTPs), password resets, welcome messages, enquiry acknowledgements,
              showroom appointments, and site visit confirmations are processed through our authentication and
              SMTP delivery infrastructure so you receive timely updates securely.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">3. How Enquiry Information Is Shared</h2>
            <p>
              Your enquiry details are routed only to assigned SwarnaBhumi brokerage advisors and the specific
              verified jewellery showroom, builder, owner, or vertical administrator handling your request. We
              do not sell your personal contact data to unrelated third-party marketers.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">4. Security &amp; Access Control</h2>
            <p>
              Customer records, favourites, enquiries, and support messages are isolated via role-based access
              controls and database row-level security so other customers cannot view your private activity.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-bhumi-900">5. Managing Your Data</h2>
            <p>
              You can review or update your profile details from your Customer Dashboard, or request assistance
              via our{" "}
              <Link href="/support" className="font-medium text-bhumi-700 underline">
                Customer Support Desk
              </Link>
              . Also review our{" "}
              <Link href="/terms" className="font-medium text-bhumi-700 underline">
                Terms of Use
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
