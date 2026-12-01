import { NextRequest } from "next/server";
import { enforceRateLimit, handleApiError, jsonOk } from "@/lib/api/http";
import { getSessionUser, requireAuth } from "@/lib/auth/session";
import { getBackendMode, queryOne, queryRows } from "@/lib/db/local-pg";
import { createLeadWithAutoAssignment } from "@/lib/services/crm-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createLeadSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const sp = req.nextUrl.searchParams;
    const verticalFilter = sp.get("vertical");
    const statusFilter = sp.get("status");
    const scope = sp.get("scope");

    const isSuperAdmin = user.roles.includes("admin");
    const isSwarnaAdmin = user.roles.includes("swarna_admin");
    const isBhumiAdmin = user.roles.includes("bhumi_admin");
    const isAreaManager = user.roles.includes("area_manager");
    const isSalesRep = user.roles.includes("sales_rep");
    const isPartner =
      user.roles.includes("gold_partner") || user.roles.includes("property_partner");

    const isStaffOrPartner =
      isSuperAdmin ||
      isSwarnaAdmin ||
      isBhumiAdmin ||
      isAreaManager ||
      isSalesRep ||
      isPartner;

    if (getBackendMode() === "supabase") {
      // RLS in Supabase enforces exact user/rep/partner/vertical-admin visibility on leads!
      const supabase = await createSupabaseServerClient();
      let query = supabase
        .from("leads")
        .select(
          `id, lead_code, customer_id, customer_name, customer_email, customer_phone,
           vertical, gold_shop_id, jewellery_product_id, property_id, partner_id,
           assigned_rep_id, district_id, city_id, lead_source, status,
           priority, customer_requirements, budget_min_inr, budget_max_inr,
           next_follow_up_at, last_activity_at, created_at,
           cities(name), districts(name), jewellery_products(name), gold_shops(name),
           properties(title), partner_profiles(business_name),
           sales_representatives(profiles(full_name, phone))`
        )
        .order("last_activity_at", { ascending: false });

      if (scope === "customer" || !isStaffOrPartner) {
        query = query.eq("customer_id", user.id);
      } else if (!isSuperAdmin) {
        if (isSwarnaAdmin && !isBhumiAdmin) {
          query = query.eq("vertical", "swarna");
        } else if (isBhumiAdmin && !isSwarnaAdmin) {
          query = query.eq("vertical", "bhumi");
        }
      }

      if (verticalFilter && ["swarna", "bhumi"].includes(verticalFilter)) {
        query = query.eq("vertical", verticalFilter);
      }
      if (statusFilter) {
        query = query.eq("status", statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;

      const mapped = (data ?? []).map((row: Record<string, unknown>) => {
        const repObj = (row.sales_representatives as Record<string, unknown>) ?? {};
        const repProf = (repObj.profiles as Record<string, unknown>) ?? {};
        return {
          ...row,
          city_name: ((row.cities as Record<string, unknown>) ?? {}).name ?? null,
          district_name: ((row.districts as Record<string, unknown>) ?? {}).name ?? null,
          product_name: ((row.jewellery_products as Record<string, unknown>) ?? {}).name ?? null,
          shop_name: ((row.gold_shops as Record<string, unknown>) ?? {}).name ?? null,
          property_title: ((row.properties as Record<string, unknown>) ?? {}).title ?? null,
          partner_name: ((row.partner_profiles as Record<string, unknown>) ?? {}).business_name ?? null,
          assigned_rep_name: repProf.full_name ?? null,
          assigned_rep_phone: repProf.phone ?? null,
          priority: isStaffOrPartner && scope !== "customer" ? row.priority : undefined,
        };
      });

      return jsonOk({ leads: mapped });
    }

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (scope === "customer" || !isStaffOrPartner) {
      params.push(user.id);
      conditions.push(`l.customer_id = $${params.length}`);
    } else if (!isSuperAdmin) {
      const orClauses: string[] = [];
      if (isSwarnaAdmin) {
        orClauses.push(`l.vertical = 'swarna'`);
      }
      if (isBhumiAdmin) {
        orClauses.push(`l.vertical = 'bhumi'`);
      }
      if (isAreaManager) {
        const rep = await queryOne<{ id: string }>(
          `SELECT id FROM public.sales_representatives WHERE user_id = $1`,
          [user.id]
        );
        if (rep) {
          params.push(rep.id);
          orClauses.push(
            `(l.city_id IN (SELECT city_id FROM public.sales_territories WHERE rep_id = $${params.length} AND city_id IS NOT NULL)
              OR l.district_id IN (SELECT district_id FROM public.sales_territories WHERE rep_id = $${params.length} AND district_id IS NOT NULL)
              OR l.assigned_rep_id = $${params.length})`
          );
        }
      }
      if (isSalesRep) {
        const rep = await queryOne<{ id: string }>(
          `SELECT id FROM public.sales_representatives WHERE user_id = $1 AND is_active = true`,
          [user.id]
        );
        if (rep) {
          params.push(rep.id);
          orClauses.push(`l.assigned_rep_id = $${params.length}`);
        }
      }
      if (isPartner) {
        params.push(user.id);
        orClauses.push(
          `l.partner_id IN (
            SELECT id FROM public.partner_profiles WHERE owner_user_id = $${params.length}
            UNION
            SELECT partner_id FROM public.partner_users WHERE user_id = $${params.length} AND is_active = true
          )`
        );
      }
      params.push(user.id);
      orClauses.push(`l.customer_id = $${params.length}`);
      conditions.push(`(${orClauses.join(" OR ")})`);
    }

    if (verticalFilter && ["swarna", "bhumi"].includes(verticalFilter)) {
      params.push(verticalFilter);
      conditions.push(`l.vertical = $${params.length}`);
    }
    if (statusFilter) {
      params.push(statusFilter);
      conditions.push(`l.status = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const leads = await queryRows(
      `SELECT l.id, l.lead_code, l.customer_id, l.customer_name, l.customer_email, l.customer_phone,
              l.vertical, l.gold_shop_id, l.jewellery_product_id, l.property_id, l.partner_id,
              l.assigned_rep_id, l.district_id, l.city_id, l.lead_source, l.status,
              l.priority, l.customer_requirements, l.budget_min_inr, l.budget_max_inr,
              l.next_follow_up_at, l.last_activity_at, l.created_at,
              c.name AS city_name, d.name AS district_name,
              jp.name AS product_name, gs.name AS shop_name,
              p.title AS property_title, pp.business_name AS partner_name,
              rep_prof.full_name AS assigned_rep_name, rep_prof.phone AS assigned_rep_phone
       FROM public.leads l
       LEFT JOIN public.cities c ON c.id = l.city_id
       LEFT JOIN public.districts d ON d.id = l.district_id
       LEFT JOIN public.jewellery_products jp ON jp.id = l.jewellery_product_id
       LEFT JOIN public.gold_shops gs ON gs.id = l.gold_shop_id
       LEFT JOIN public.properties p ON p.id = l.property_id
       LEFT JOIN public.partner_profiles pp ON pp.id = l.partner_id
       LEFT JOIN public.sales_representatives sr ON sr.id = l.assigned_rep_id
       LEFT JOIN public.profiles rep_prof ON rep_prof.id = sr.user_id
       ${whereSql}
       ORDER BY l.last_activity_at DESC`,
      params
    );

    const sanitized =
      isStaffOrPartner && scope !== "customer"
        ? leads
        : leads.map((lead) => ({
            ...lead,
            priority: undefined,
          }));

    return jsonOk({ leads: sanitized });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`lead:${ip}`, 15, 60_000);
    const user = await getSessionUser();
    const body = await req.json();
    const parsed = createLeadSchema.parse(body);

    const created = await createLeadWithAutoAssignment({
      actor: user,
      ...parsed,
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
