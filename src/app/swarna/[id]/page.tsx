import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Info, ShieldCheck } from "lucide-react";
import { LeadEnquiryForm } from "@/components/forms/LeadEnquiryForm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionUser } from "@/lib/auth/session";
import { executeSql, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { calculateGoldPriceBreakdown, formatInr } from "@/lib/services/gold-calculator";
import type { MakingChargeType, Purity } from "@/lib/types/domain";

export const dynamic = "force-dynamic";

export default async function SwarnaProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const pg = await getLocalPg();
  await seedDatabase(pg);
  const { id } = await params;
  const user = await getSessionUser();

  const product = await queryOne<{
    id: string;
    shop_id: string;
    category_name: string;
    name: string;
    slug: string;
    sku: string | null;
    description: string | null;
    purity: Purity;
    gross_weight_g: string;
    net_gold_weight_g: string;
    stone_weight_g: string;
    making_charge_type: MakingChargeType;
    making_charge_value: string;
    wastage_pct: string;
    stone_charges_inr: string;
    gst_pct: string;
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
  }>(
    `SELECT jp.*, jc.name AS category_name,
            gs.name AS shop_name, gs.address AS shop_address, gs.phone AS shop_phone,
            gs.bis_license_no, gs.hallmark_center_info, gs.district_id, gs.city_id,
            c.name AS city_name, d.name AS district_name,
            pp.id AS partner_id, pp.business_name AS partner_business_name,
            pp.verification_badge AS partner_verification_badge
     FROM public.jewellery_products jp
     JOIN public.jewellery_categories jc ON jc.id = jp.category_id
     JOIN public.gold_shops gs ON gs.id = jp.shop_id
     JOIN public.partner_profiles pp ON pp.id = gs.partner_id
     JOIN public.cities c ON c.id = gs.city_id
     JOIN public.districts d ON d.id = c.district_id
     WHERE (jp.id::text = $1 OR jp.slug = $1)
       AND jp.is_published = true AND jp.verification_status = 'approved'
       AND pp.approval_status = 'approved'`,
    [id]
  );

  if (!product) notFound();

  if (user) {
    await executeSql(
      `INSERT INTO public.recently_viewed (user_id, item_type, item_id, viewed_at)
       VALUES ($1, 'jewellery_product', $2, now())
       ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET viewed_at = now()`,
      [user.id, product.id]
    );
  }

  const rateRow = await queryOne<{
    rate_per_gram_inr: string;
    source_name: string;
    effective_date: string;
  }>(
    `SELECT rate_per_gram_inr, source_name, effective_date
     FROM public.gold_rate_history
     WHERE purity = $1 AND is_current = true
     ORDER BY created_at DESC LIMIT 1`,
    [product.purity]
  );

  const breakdown = calculateGoldPriceBreakdown({
    purity: product.purity,
    ratePerGramInr: Number(rateRow?.rate_per_gram_inr ?? 7190),
    netGoldWeightG: Number(product.net_gold_weight_g),
    makingChargeType: product.making_charge_type,
    makingChargeValue: Number(product.making_charge_value),
    wastagePct: Number(product.wastage_pct),
    stoneChargesInr: Number(product.stone_charges_inr),
    gstPct: Number(product.gst_pct),
  });

  const schemes = await queryRows<{
    id: string;
    title: string;
    duration_months: number;
    min_monthly_inr: string;
    bonus_benefit: string;
  }>(
    `SELECT id, title, duration_months, min_monthly_inr, bonus_benefit FROM public.gold_schemes WHERE shop_id = $1 AND is_active = true`,
    [product.shop_id]
  );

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
