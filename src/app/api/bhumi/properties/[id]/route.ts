import { NextRequest } from "next/server";
import { handleApiError, jsonError, jsonOk } from "@/lib/api/http";
import { getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const pg = await getLocalPg();
    await seedDatabase(pg);
    const { id } = await context.params;

    const property = await queryOne<{ id: string }>(
      `SELECT p.*, s.name AS state_name, d.name AS district_name, c.name AS city_name,
              l.name AS locality_name, pp.business_name AS partner_business_name,
              pp.partner_type, pp.phone AS partner_phone, pp.verification_badge AS partner_verification_badge,
              pp.rera_registration_no AS partner_rera_no, pp.rera_valid_until AS partner_rera_valid_until,
              b.name AS builder_name, b.rera_project_no AS builder_rera_no, b.established_year, b.completed_projects_count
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

    if (!property) {
      return jsonError(404, "Property listing not found.");
    }

    const amenities = await queryRows<{ amenity_name: string }>(
      `SELECT amenity_name FROM public.property_amenities WHERE property_id = $1 ORDER BY amenity_name`,
      [property.id]
    );

    // Expose document review metadata (type, review status, reviewer note, limitations) WITHOUT exposing private uploaded file paths to unauthenticated guests
    const documentSummaries = await queryRows(
      `SELECT id, document_type, file_name, review_status, reviewed_at, expiry_date, review_notes, verification_limitations
       FROM public.property_documents WHERE property_id = $1 ORDER BY created_at DESC`,
      [property.id]
    );

    return jsonOk({
      property: {
        ...property,
        amenities: amenities.map((a) => a.amenity_name),
      },
      documentSummaries,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
