import { handleApiError, jsonOk } from "@/lib/api/http";
import { getLocalPg, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";

export async function GET() {
  try {
    const pg = await getLocalPg();
    await seedDatabase(pg);

    const states = await queryRows(`SELECT * FROM public.states WHERE is_active = true ORDER BY name`);
    const districts = await queryRows(
      `SELECT * FROM public.districts WHERE is_active = true ORDER BY name`
    );
    const cities = await queryRows(
      `SELECT c.*, d.name AS district_name, s.name AS state_name
       FROM public.cities c
       JOIN public.districts d ON d.id = c.district_id
       JOIN public.states s ON s.id = d.state_id
       ORDER BY c.is_pilot DESC, c.is_operational DESC, c.name`
    );
    const localities = await queryRows(
      `SELECT * FROM public.localities WHERE is_active = true ORDER BY name`
    );

    return jsonOk({ states, districts, cities, localities });
  } catch (err) {
    return handleApiError(err);
  }
}
