import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, jsonOk } from "@/lib/api/http";
import { requireAuth } from "@/lib/auth/session";
import { executeSql, getBackendMode, queryOne, queryRows } from "@/lib/db/local-pg";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      const [{ data: profileRaw }, { data: addrRaw }] = await Promise.all([
        sb
          .from("profiles")
          .select("id, email, full_name, phone, preferred_city_id, cities(name)")
          .eq("id", user.id)
          .maybeSingle(),
        sb
          .from("customer_addresses")
          .select("*, cities(name), localities(name)")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
      ]);

      const profile = profileRaw
        ? {
            id: profileRaw.id,
            email: profileRaw.email,
            full_name: profileRaw.full_name,
            phone: profileRaw.phone,
            preferred_city_id: profileRaw.preferred_city_id,
            preferred_city_name:
              ((profileRaw.cities as unknown as Record<string, unknown>) ?? {}).name ?? null,
          }
        : null;

      const addresses = (addrRaw ?? []).map((a: Record<string, unknown>) => ({
        ...a,
        city_name: ((a.cities as Record<string, unknown>) ?? {}).name ?? null,
        locality_name: ((a.localities as Record<string, unknown>) ?? {}).name ?? null,
      }));
      return jsonOk({ profile, addresses, roles: user.roles });
    }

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

    if (getBackendMode() === "supabase") {
      const sb = await createSupabaseServerClient();
      if (
        parsed.fullName !== undefined ||
        parsed.phone !== undefined ||
        parsed.preferredCityId !== undefined
      ) {
        const upd: Record<string, unknown> = {};
        if (parsed.fullName !== undefined) upd.full_name = parsed.fullName;
        if (parsed.phone !== undefined) upd.phone = parsed.phone;
        if (parsed.preferredCityId !== undefined) upd.preferred_city_id = parsed.preferredCityId;
        await sb.from("profiles").update(upd).eq("id", user.id);
      }
      if (parsed.address) {
        await sb.from("customer_addresses").insert({
          user_id: user.id,
          label: parsed.address.label,
          address_line: parsed.address.addressLine,
          city_id: parsed.address.cityId ?? null,
          locality_id: parsed.address.localityId ?? null,
          pincode: parsed.address.pincode ?? null,
        });
      }
      return jsonOk({ updated: true });
    }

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
