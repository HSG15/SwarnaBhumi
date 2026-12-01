import { NextRequest } from "next/server";
import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api/http";
import { requireRole, requireVerticalAdmin } from "@/lib/auth/session";
import { executeSql, getBackendMode, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const createGeoSchema = z.object({
  kind: z.enum(["district", "city", "locality"]),
  stateId: z.string().uuid().optional(),
  districtId: z.string().uuid().optional(),
  cityId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  pincode: z.string().trim().max(12).optional(),
  isPilot: z.boolean().optional(),
  isOperational: z.boolean().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

const patchCitySchema = z.object({
  cityId: z.string().uuid(),
  isOperational: z.boolean().optional(),
  isPilot: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireRole(["admin", "area_manager", "bhumi_admin"]);
    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      const [{ data: states }, { data: districts }, { data: cities }, { data: localities }] =
        await Promise.all([
          supabase.from("states").select("*").order("name"),
          supabase.from("districts").select("*").order("name"),
          supabase.from("cities").select("*, districts(name)").order("name"),
          supabase.from("localities").select("*, cities(name)").order("name"),
        ]);
      return jsonOk({
        states: states ?? [],
        districts: districts ?? [],
        cities: (cities ?? []).map((c: Record<string, unknown>) => ({
          ...c,
          district_name: String(((c.districts as Record<string, unknown>) ?? {}).name ?? ""),
        })),
        localities: (localities ?? []).map((l: Record<string, unknown>) => ({
          ...l,
          city_name: String(((l.cities as Record<string, unknown>) ?? {}).name ?? ""),
        })),
      });
    }

    const states = await queryRows(`SELECT * FROM public.states ORDER BY name`);
    const districts = await queryRows(`SELECT * FROM public.districts ORDER BY name`);
    const cities = await queryRows(
      `SELECT c.*, d.name AS district_name FROM public.cities c JOIN public.districts d ON d.id = c.district_id ORDER BY c.name`
    );
    const localities = await queryRows(
      `SELECT l.*, c.name AS city_name FROM public.localities l JOIN public.cities c ON c.id = l.city_id ORDER BY l.name`
    );
    return jsonOk({ states, districts, cities, localities });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireVerticalAdmin("bhumi");
    const body = await req.json();
    const parsed = createGeoSchema.parse(body);

    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      if (parsed.kind === "district") {
        if (!parsed.stateId) throw new HttpError(400, "stateId is required.");
        const { error } = await supabase
          .from("districts")
          .insert({ state_id: parsed.stateId, name: parsed.name });
        if (error) throw new HttpError(400, error.message);
      } else if (parsed.kind === "city") {
        if (!parsed.districtId) throw new HttpError(400, "districtId is required.");
        const { error } = await supabase.from("cities").insert({
          district_id: parsed.districtId,
          name: parsed.name,
          is_pilot: Boolean(parsed.isPilot),
          is_operational: Boolean(parsed.isOperational),
          latitude: parsed.latitude ?? null,
          longitude: parsed.longitude ?? null,
        });
        if (error) throw new HttpError(400, error.message);
      } else {
        if (!parsed.cityId) throw new HttpError(400, "cityId is required.");
        const { error } = await supabase.from("localities").insert({
          city_id: parsed.cityId,
          name: parsed.name,
          pincode: parsed.pincode ?? null,
        });
        if (error) throw new HttpError(400, error.message);
      }
    } else {
      if (parsed.kind === "district") {
        if (!parsed.stateId) throw new HttpError(400, "stateId is required.");
        await executeSql(`INSERT INTO public.districts (state_id, name) VALUES ($1, $2)`, [
          parsed.stateId,
          parsed.name,
        ]);
      } else if (parsed.kind === "city") {
        if (!parsed.districtId) throw new HttpError(400, "districtId is required.");
        await executeSql(
          `INSERT INTO public.cities (district_id, name, is_pilot, is_operational, latitude, longitude)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            parsed.districtId,
            parsed.name,
            Boolean(parsed.isPilot),
            Boolean(parsed.isOperational),
            parsed.latitude ?? null,
            parsed.longitude ?? null,
          ]
        );
      } else {
        if (!parsed.cityId) throw new HttpError(400, "cityId is required.");
        await executeSql(
          `INSERT INTO public.localities (city_id, name, pincode) VALUES ($1,$2,$3)`,
          [parsed.cityId, parsed.name, parsed.pincode ?? null]
        );
      }
    }

    await writeAuditLog({
      actorId: admin.id,
      action: "geography_created",
      entityType: parsed.kind,
      entityId: parsed.name,
    });
    return jsonOk({ created: true }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireVerticalAdmin("bhumi");
    const body = await req.json();
    const parsed = patchCitySchema.parse(body);

    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      const upd: Record<string, unknown> = {};
      if (parsed.isOperational !== undefined) upd.is_operational = parsed.isOperational;
      if (parsed.isPilot !== undefined) upd.is_pilot = parsed.isPilot;
      const { error } = await supabase.from("cities").update(upd).eq("id", parsed.cityId);
      if (error) throw new HttpError(400, error.message);
    } else {
      await executeSql(
        `UPDATE public.cities
         SET is_operational = COALESCE($1, is_operational),
             is_pilot = COALESCE($2, is_pilot)
         WHERE id = $3`,
        [parsed.isOperational ?? null, parsed.isPilot ?? null, parsed.cityId]
      );
    }

    await writeAuditLog({
      actorId: admin.id,
      action: "city_status_updated",
      entityType: "city",
      entityId: parsed.cityId,
      details: parsed,
    });
    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
