import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Info, ShieldCheck } from "lucide-react";
import { LeadEnquiryForm } from "@/components/forms/LeadEnquiryForm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionUser } from "@/lib/auth/session";
import { executeSql, getBackendMode } from "@/lib/db/local-pg";
import { getPublishedSwarnaProductDetail } from "@/lib/repositories/catalog";
import { formatInr } from "@/lib/services/gold-calculator";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MakingChargeType, Purity } from "@/lib/types/domain";

export const dynamic = "force-dynamic";

export default async function SwarnaProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getSessionUser();
  const detail = await getPublishedSwarnaProductDetail(id);
  if (!detail) notFound();

  const product = detail.product as unknown as {
    id: string;
    shop_id: string;
    category_name: string;
    name: string;
    slug: string;
    sku: string | null;
    description: string | null;
    purity: Purity;
    gross_weight_g: number;
    net_gold_weight_g: number;
    stone_weight_g: number;
    making_charge_type: MakingChargeType;
    making_charge_value: number;
    wastage_pct: number;
    stone_charges_inr: number;
    gst_pct: number;
    huid_code: string | null;
    stock_status: string;
    image_urls: string[];
    updated_at: string;
    shop_name: string;
    shop_address: string;
    shop_phone: string;
    bis_license_no: string | null;
    hallmark_center_info: string | null;
    district_id: string | null;
    city_id: string;
    city_name: string;
    district_name: string;
    partner_id: string;
    partner_business_name: string;
    partner_verification_badge: string;
  };
  const rateRow = detail.rateInfo as {
    rate_per_gram_inr: string | number;
    source_name: string;
    effective_date: string;
  } | null;
  const breakdown = detail.priceBreakdown;
  const schemes = detail.schemes as Array<{
    id: string;
    title: string;
    duration_months: number;
    min_monthly_inr: string | number;
    bonus_benefit: string;
  }>;

  if (user) {
    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      await supabase.from("recently_viewed").upsert(
        {
          user_id: user.id,
          item_type: "jewellery_product",
          item_id: product.id,
          viewed_at: new Date().toISOString(),
        },
        { onConflict: "user_id,item_type,item_id" }
      );
    } else {
      await executeSql(
        `INSERT INTO public.recently_viewed (user_id, item_type, item_id, viewed_at)
         VALUES ($1, 'jewellery_product', $2, now())
         ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET viewed_at = now()`,
        [user.id, product.id]
      );
    }
  }

  return (
    <div className="bg-ivory-50/40">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <Link
          href="/swarna"
          className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground hover:text-bhumi-900 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Swarna Catalogue
        </Link>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <Card className="overflow-hidden border-ivory-300">
              <div className="aspect-[16/10] bg-swarna-50 border-b border-ivory-300">
                <img
                  src={product.image_urls?.[0] || "/images/swarna-necklace.svg"}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <CardHeader>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="default">{product.purity} Gold</Badge>
                  <Badge variant="outline">{product.category_name}</Badge>
                  <Badge variant="success">{product.stock_status.replaceAll("_", " ")}</Badge>
                </div>
                <CardTitle className="font-editorial text-3xl sm:text-4xl font-semibold mt-2">
                  {product.name}
                </CardTitle>
                <CardDescription className="text-sm leading-relaxed">
                  {product.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3.5">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Gross Weight
                    </div>
                    <div className="font-serif text-xl font-semibold text-bhumi-900 mt-0.5">
                      {Number(product.gross_weight_g).toFixed(3)} g
                    </div>
                  </div>
                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3.5">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Net Gold Weight
                    </div>
                    <div className="font-serif text-xl font-semibold text-bhumi-900 mt-0.5">
                      {Number(product.net_gold_weight_g).toFixed(3)} g
                    </div>
                  </div>
                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3.5">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Stone Weight
                    </div>
                    <div className="font-serif text-xl font-semibold text-bhumi-900 mt-0.5">
                      {Number(product.stone_weight_g).toFixed(3)} g
                    </div>
                  </div>
                </div>

                <div className="rounded-md border border-swarna-200 bg-swarna-50/55 p-5 space-y-2.5 text-sm">
                  <div className="font-serif text-lg font-semibold text-bhumi-900">
                    Indicative Price Breakdown ({product.purity} @{" "}
                    {formatInr(breakdown.ratePerGramInr)}/g)
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gold Value</span>
                    <span className="font-medium">{formatInr(breakdown.goldValueInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Making Charges ({product.making_charge_type})
                    </span>
                    <span className="font-medium">{formatInr(breakdown.makingChargesInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Wastage ({breakdown.wastagePct}%)
                    </span>
                    <span className="font-medium">{formatInr(breakdown.wastageValueInr)}</span>
                  </div>
                  {breakdown.stoneChargesInr > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Stone / Gem Charges</span>
                      <span className="font-medium">{formatInr(breakdown.stoneChargesInr)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">GST ({breakdown.gstPct}%)</span>
                    <span className="font-medium">{formatInr(breakdown.gstInr)}</span>
                  </div>
                  <div className="flex justify-between items-baseline border-t border-swarna-200 pt-3 font-semibold text-bhumi-900">
                    <span>Indicative Estimated Total</span>
                    <span className="font-serif text-2xl">
                      {formatInr(breakdown.estimatedTotalInr)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground pt-1 flex items-start gap-1.5 leading-relaxed">
                    <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-swarna-700" />
                    Source: {rateRow?.source_name ?? "Admin Desk"}. Submitting an enquiry does not
                    reserve stock automatically; final GST invoice and exact weight billing are
                    issued by {product.shop_name}.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <ShieldCheck className="h-5 w-5 text-swarna-700" />
                  Jeweller &amp; BIS Hallmark Verification
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-serif text-xl font-semibold text-bhumi-900">
                      {product.shop_name}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {product.shop_address} &middot; {product.city_name}, {product.district_name}
                    </div>
                  </div>
                  <Badge variant="success">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {product.partner_verification_badge.replaceAll("_", " ")}
                  </Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 text-xs bg-ivory-50 p-4 rounded-[4px] border border-ivory-300">
                  <div>
                    <span className="text-muted-foreground block">BIS Jeweller License</span>
                    <strong className="text-bhumi-900">
                      {product.bis_license_no || "Submitted for verification"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Product HUID Code</span>
                    <strong className="text-bhumi-900">
                      {product.huid_code || "Issued at showroom billing"}
                    </strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-muted-foreground block">Hallmarking Centre Info</span>
                    <span>{product.hallmark_center_info || "BIS Authorized Centre"}</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Customers can independently verify any 6-digit alphanumeric HUID via the official{" "}
                  <a
                    href="https://www.bis.gov.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-medium text-bhumi-700"
                  >
                    Bureau of Indian Standards (bis.gov.in)
                  </a>{" "}
                  or BIS Care app during showroom inspection.
                </p>

                {schemes.length > 0 && (
                  <div className="pt-3 border-t border-ivory-300 space-y-2">
                    <div className="eyebrow-label text-bhumi-700">
                      Active Gold Savings Plans at this Showroom
                    </div>
                    {schemes.map((sc) => (
                      <div
                        key={sc.id}
                        className="rounded-[4px] border border-ivory-300 p-3 text-xs bg-ivory-50/70"
                      >
                        <strong>{sc.title}</strong> ({sc.duration_months} mos &middot; Min{" "}
                        {formatInr(Number(sc.min_monthly_inr))}/mo) &mdash; {sc.bonus_benefit}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <LeadEnquiryForm
              vertical="swarna"
              user={user}
              goldShopId={product.shop_id}
              jewelleryProductId={product.id}
              partnerId={product.partner_id}
              districtId={product.district_id ?? undefined}
              cityId={product.city_id}
              subjectTitle={product.name}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
