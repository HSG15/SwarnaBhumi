import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { executeSql, queryOne, queryRows } from "@/lib/db/local-pg";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(8).max(20).optional().nullable(),
  preferredCityId: z.string().uuid().optional().nullable(),
  address: z
    .object({
      label: z.string().trim().min(1).max(60),
      addressLine: z.string().trim().min(5).max(300),
      cityId: z.string().uuid().optional().nullable(),
      localityId: z.string().uuid().optional().nullable(),
      pincode: z.string().trim().max(12).optional().nullable(),
    })
    .optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const profile = await queryOne(
      `SELECT p.id, p.email, p.full_name, p.phone, p.preferred_city_id, c.name AS preferred_city_name
       FROM public.profiles p
       LEFT JOIN public.cities c ON c.id = p.preferred_city_id
       WHERE p.id = $1`,
      [user.id]
    );
    const addresses = await queryRows(
      `SELECT ca.*, c.name AS city_name, l.name AS locality_name
       FROM public.customer_addresses ca
       LEFT JOIN public.cities c ON c.id = ca.city_id
       LEFT JOIN public.localities l ON l.id = ca.locality_id
       WHERE ca.user_id = $1
       ORDER BY ca.created_at DESC`,
      [user.id]
    );
    return jsonOk({ profile, addresses, roles: user.roles });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = updateProfileSchema.parse(body);

    if (parsed.fullName !== undefined || parsed.phone !== undefined || parsed.preferredCityId !== undefined) {
      await executeSql(
        `UPDATE public.profiles
         SET full_name = COALESCE($1, full_name),
             phone = COALESCE($2, phone),
             preferred_city_id = COALESCE($3, preferred_city_id)
         WHERE id = $4`,
        [parsed.fullName ?? null, parsed.phone ?? null, parsed.preferredCityId ?? null, user.id]
      );
    }

    if (parsed.address) {
      await executeSql(
        `INSERT INTO public.customer_addresses (user_id, label, address_line, city_id, locality_id, pincode)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          user.id,
          parsed.address.label,
          parsed.address.addressLine,
          parsed.address.cityId ?? null,
          parsed.address.localityId ?? null,
          parsed.address.pincode ?? null,
        ]
      );
    }

    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
