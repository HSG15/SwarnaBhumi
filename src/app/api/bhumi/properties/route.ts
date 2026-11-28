import { NextRequest } from "next/server";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { getLocalPg, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";

export async function GET(req: NextRequest) {
  try {
    const pg = await getLocalPg();
    await seedDatabase(pg);

    const sp = req.nextUrl.searchParams;
    const districtId = sp.get("districtId");
    const cityId = sp.get("cityId");
    const localityId = sp.get("localityId");
    const propertyType = sp.get("propertyType");
    const minPrice = Number(sp.get("minPrice") || 0);
    const maxPrice = Number(sp.get("maxPrice") || 0);
    const minArea = Number(sp.get("minArea") || 0);
    const sellerType = sp.get("sellerType");
    const search = sp.get("q")?.trim().toLowerCase() ?? "";

    const conditions: string[] = [
      `p.listing_status = 'published'`,
      `pp.approval_status = 'approved'`,
    ];
    const params: unknown[] = [];

    if (districtId) {
      params.push(districtId);
      conditions.push(`p.district_id = $${params.length}`);
    }
    if (cityId) {
      params.push(cityId);
      conditions.push(`p.city_id = $${params.length}`);
    }
    if (localityId) {
      params.push(localityId);
      conditions.push(`p.locality_id = $${params.length}`);
    }
    if (propertyType) {
      params.push(propertyType);
      conditions.push(`p.property_type = $${params.length}`);
    }
    if (minPrice > 0) {
      params.push(minPrice);
      conditions.push(`p.total_price_inr >= $${params.length}`);
    }
    if (maxPrice > 0) {
      params.push(maxPrice);
      conditions.push(`p.total_price_inr <= $${params.length}`);
    }
    if (minArea > 0) {
      params.push(minArea);
      conditions.push(`p.area_sqft >= $${params.length}`);
    }
    if (sellerType) {
      params.push(sellerType);
      conditions.push(`pp.partner_type = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(lower(p.title) LIKE $${params.length} OR lower(p.address_line) LIKE $${params.length} OR lower(p.description) LIKE $${params.length})`
      );
    }

    const properties = await queryRows(
      `SELECT p.*, s.name AS state_name, d.name AS district_name, c.name AS city_name,
              l.name AS locality_name, pp.business_name AS partner_business_name,
              pp.partner_type, pp.verification_badge AS partner_verification_badge,
              pp.rera_registration_no AS partner_rera_no, b.name AS builder_name,
              COALESCE(
                (SELECT json_agg(pa.amenity_name) FROM public.property_amenities pa WHERE pa.property_id = p.id),
                '[]'::json
              ) AS amenities
       FROM public.properties p
       JOIN public.states s ON s.id = p.state_id
       JOIN public.districts d ON d.id = p.district_id
       JOIN public.cities c ON c.id = p.city_id
       LEFT JOIN public.localities l ON l.id = p.locality_id
       JOIN public.partner_profiles pp ON pp.id = p.partner_id
       LEFT JOIN public.builders b ON b.id = p.builder_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY p.is_featured DESC, p.updated_at DESC`,
      params
    );

    return jsonOk({ properties });
  } catch (err) {
    return handleApiError(err);
  }
}
