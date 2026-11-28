import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  FileCheck2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { LeadEnquiryForm } from "@/components/forms/LeadEnquiryForm";
import { PropertyMap } from "@/components/maps/PropertyMap";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionUser } from "@/lib/auth/session";
import { executeSql, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { formatInr } from "@/lib/services/gold-calculator";

export const dynamic = "force-dynamic";

export default async function BhumiPropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const pg = await getLocalPg();
  await seedDatabase(pg);
  const { id } = await params;
  const user = await getSessionUser();

  const property = await queryOne<{
    id: string;
    partner_id: string;
    title: string;
    slug: string;
    property_type: string;
    description: string;
    state_name: string;
    district_id: string;
    district_name: string;
    city_id: string;
    city_name: string;
    locality_name: string | null;
    address_line: string;
    latitude: string | null;
    longitude: string | null;
    total_price_inr: string;
    area_sqft: string;
    price_per_sqft_inr: string;
    dimensions: string | null;
    facing: string | null;
    road_access: string | null;
    water_available: boolean;
    electricity_available: boolean;
    availability_status: string;
    rera_applicable: boolean;
    rera_number: string | null;
    rera_valid_until: string | null;
    rera_exemption_note: string | null;
    document_review_status: string;
    verification_limitations: string;
    image_urls: string[];
    updated_at: string;
    partner_business_name: string;
    partner_type: string;
    partner_verification_badge: string;
    partner_rera_no: string | null;
    builder_name: string | null;
    builder_rera_no: string | null;
  }>(
    `SELECT p.*, s.name AS state_name, d.name AS district_name, c.name AS city_name,
            l.name AS locality_name, pp.business_name AS partner_business_name,
            pp.partner_type, pp.verification_badge AS partner_verification_badge,
            pp.rera_registration_no AS partner_rera_no,
            b.name AS builder_name, b.rera_project_no AS builder_rera_no
     FROM public.properties p
     JOIN public.states s ON s.id = p.state_id
     JOIN public.districts d ON d.id = p.district_id
     JOIN public.cities c ON c.id = p.city_id
     LEFT JOIN public.localities l ON l.id = p.locality_id
     JOIN public.partner_profiles pp ON pp.id = p.partner_id
     LEFT JOIN public.builders b ON b.id = p.builder_id
     WHERE (p.id::text = $1 OR p.slug = $1)
       AND p.listing_status = 'published'
       AND pp.approval_status = 'approved'`,
    [id]
  );

  if (!property) notFound();

  if (user) {
    await executeSql(
      `INSERT INTO public.recently_viewed (user_id, item_type, item_id, viewed_at)
       VALUES ($1, 'property', $2, now())
       ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET viewed_at = now()`,
      [user.id, property.id]
    );
  }

  const amenities = await queryRows<{ amenity_name: string }>(
    `SELECT amenity_name FROM public.property_amenities WHERE property_id = $1 ORDER BY amenity_name`,
    [property.id]
  );

  const docs = await queryRows<{
    id: string;
    document_type: string;
    file_name: string;
    review_status: string;
    reviewed_at: string | null;
    review_notes: string | null;
    verification_limitations: string | null;
  }>(
    `SELECT id, document_type, file_name, review_status, reviewed_at, review_notes, verification_limitations
     FROM public.property_documents WHERE property_id = $1 ORDER BY created_at DESC`,
    [property.id]
  );

  return (
    <div className="bg-ivory-50/40">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <Link
          href="/bhumi"
          className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground hover:text-bhumi-900 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Bhumi Real Estate Catalogue
        </Link>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <Card className="overflow-hidden border-ivory-300">
              <div className="aspect-[16/9] bg-bhumi-50 border-b border-ivory-300">
                <img
                  src={property.image_urls?.[0] || "/images/bhumi-plot.svg"}
                  alt={property.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <CardHeader>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="bhumi">{property.property_type.replaceAll("_", " ")}</Badge>
                  <Badge variant="success">
                    {property.availability_status.replaceAll("_", " ")}
                  </Badge>
                  <Badge variant="outline">
                    Updated {new Date(property.updated_at).toLocaleDateString("en-IN")}
                  </Badge>
                </div>
                <CardTitle className="font-editorial text-3xl sm:text-4xl font-semibold mt-2">
                  {property.title}
                </CardTitle>
                <CardDescription className="flex items-center gap-1.5 text-sm">
                  <MapPin className="h-4 w-4 shrink-0 text-bhumi-600" />
                  {property.address_line} &middot; {property.city_name}, {property.district_name},{" "}
                  {property.state_name}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-[4px] border border-bhumi-200 bg-bhumi-50/70 p-3.5">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Asking Price
                    </div>
                    <div className="font-serif text-xl font-semibold text-bhumi-900 mt-0.5">
                      {formatInr(Number(property.total_price_inr))}
                    </div>
                  </div>
                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3.5">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Total Area
                    </div>
                    <div className="font-serif text-xl font-semibold text-bhumi-900 mt-0.5">
                      {Number(property.area_sqft).toLocaleString("en-IN")} sq.ft
                    </div>
                  </div>
                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3.5">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Rate / sq.ft
                    </div>
                    <div className="font-serif text-xl font-semibold text-bhumi-900 mt-0.5">
                      {formatInr(Number(property.price_per_sqft_inr))}
                    </div>
                  </div>
                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3.5">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                      Dimensions
                    </div>
                    <div className="text-sm font-semibold text-bhumi-900 mt-1">
                      {property.dimensions || "See layout"}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-foreground/90 leading-relaxed">{property.description}</p>

                <div className="grid gap-4 sm:grid-cols-2 text-sm rounded-[4px] border border-ivory-300 p-4 bg-ivory-50/60">
                  <div>
                    <span className="text-xs text-muted-foreground block">Road Access</span>
                    <span className="font-medium">
                      {property.road_access || "Confirm on site visit"}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Facing</span>
                    <span className="font-medium">{property.facing || "Not specified"}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Water Supply</span>
                    <span className="font-medium">
                      {property.water_available ? "Available" : "Verify at site"}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Electricity</span>
                    <span className="font-medium">
                      {property.electricity_available ? "Available" : "Verify at site"}
                    </span>
                  </div>
                </div>

                {amenities.length > 0 && (
                  <div>
                    <h4 className="eyebrow-label text-bhumi-700 mb-2.5">
                      Amenities &amp; Highlights
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {amenities.map((a) => (
                        <Badge key={a.amenity_name} variant="outline">
                          {a.amenity_name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">Location Map (OpenStreetMap)</CardTitle>
              </CardHeader>
              <CardContent>
                <PropertyMap
                  latitude={property.latitude ? Number(property.latitude) : null}
                  longitude={property.longitude ? Number(property.longitude) : null}
                  title={property.title}
                  address={property.address_line}
                />
              </CardContent>
            </Card>

            <Card className="border-ivory-300">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <FileCheck2 className="h-5 w-5 text-bhumi-600" />
                  Verification, RERA &amp; Property Document Transparency
                </CardTitle>
                <CardDescription>
                  Partner verification and property legal document review are tracked separately.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">1. Seller / Partner Status</div>
                    <div className="font-serif text-lg font-semibold flex items-center gap-1.5 text-bhumi-900">
                      <BadgeCheck className="h-4 w-4 text-bhumi-600" />
                      {property.partner_business_name}
                    </div>
                    <div className="text-xs">
                      Badge:{" "}
                      <strong>{property.partner_verification_badge.replaceAll("_", " ")}</strong>
                    </div>
                    {property.partner_rera_no && (
                      <div className="text-xs text-muted-foreground">
                        Partner RERA: {property.partner_rera_no}
                      </div>
                    )}
                  </div>

                  <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">
                      2. Property Document &amp; RERA Status
                    </div>
                    <div className="font-serif text-lg font-semibold flex items-center gap-1.5 text-bhumi-900">
                      <ShieldCheck className="h-4 w-4 text-bhumi-600" />
                      {property.document_review_status.replaceAll("_", " ")}
                    </div>
                    {property.rera_number ? (
                      <div className="text-xs text-bhumi-700">
                        Project RERA: <strong>{property.rera_number}</strong>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        {property.rera_exemption_note || "RERA not marked applicable"}
                      </div>
                    )}
                  </div>
                </div>

                {docs.length > 0 && (
                  <div className="space-y-2">
                    <div className="eyebrow-label text-bhumi-700">Reviewed Documents Log</div>
                    {docs.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-[4px] border border-ivory-300 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold uppercase">
                            {d.document_type.replaceAll("_", " ")}
                          </span>
                          <Badge variant={d.review_status === "reviewed" ? "success" : "warning"}>
                            {d.review_status}
                          </Badge>
                        </div>
                        {d.review_notes && <p className="text-muted-foreground">{d.review_notes}</p>}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-[4px] border border-swarna-200 bg-swarna-50 p-3.5 text-xs text-bhumi-900 leading-relaxed">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-swarna-700 mt-0.5" />
                  <div>
                    <strong>Important Legal Disclaimer:</strong> {property.verification_limitations}{" "}
                    SwarnaBhumi is a brokerage platform and not a substitute for independent title
                    verification through a qualified property advocate.
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <LeadEnquiryForm
              vertical="bhumi"
              user={user}
              propertyId={property.id}
              partnerId={property.partner_id}
              districtId={property.district_id}
              cityId={property.city_id}
              subjectTitle={property.title}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
