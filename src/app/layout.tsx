import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getSessionUser } from "@/lib/auth/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "SwarnaBhumi | Odisha Gold & Real Estate Brokerage Marketplace",
  description:
    "Discover, compare, verify, and transact across BIS-aware jewellery shops (Swarna) and RERA-tracked properties (Bhumi) in Odisha.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getSessionUser();

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-background text-foreground">
        <SiteHeader initialUser={user} />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
