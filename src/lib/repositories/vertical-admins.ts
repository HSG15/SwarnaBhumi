import { randomUUID } from "node:crypto";
import { HttpError } from "@/lib/api/http";
import { executeSql, getBackendMode, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { writeAuditLog } from "@/lib/services/audit";
import { evaluatePropertyPublishCompliance } from "@/lib/services/compliance";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { SessionUser } from "@/lib/types/domain";
import {
  bhumiAdminPropertyPatchSchema,
  bhumiAdminPropertySchema,
  swarnaAdminProductPatchSchema,
  swarnaAdminProductSchema,
  swarnaCategorySchema,
  swarnaSchemeSchema,
} from "@/lib/validators";
import type { z } from "zod";

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 60) +
    "-" +
    randomUUID().slice(0, 5)
  );
}

// ---------------------------------------------------------------------------
// SWARNA-ADMIN REPOSITORY (Strictly isolated to Swarna vertical)
// ---------------------------------------------------------------------------
async function resolveTargetSwarnaShopId(actor: SessionUser, requestedShopId?: string): Promise<string> {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    if (requestedShopId) {
      const { data: shop } = await supabase
        .from("gold_shops")
        .select("id")
        .eq("id", requestedShopId)
        .maybeSingle();
      if (!shop) throw new HttpError(404, "Selected gold showroom not found.");
      return shop.id;
    }

    const { data: existingShop } = await supabase
      .from("gold_shops")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (existingShop) return existingShop.id;

    // Auto-create Official SwarnaBhumi Showcase Partner & Shop using admin client if empty DB
    const admin = createSupabaseAdminClient();
    const { data: opCity } = await admin
      .from("cities")
      .select("id, district_id")
      .eq("is_operational", true)
      .limit(1)
      .maybeSingle();
    const { data: fallbackCity } = opCity
      ? { data: opCity }
      : await admin.from("cities").select("id, district_id").limit(1).single();

    if (!fallbackCity) {
      throw new HttpError(400, "No Odisha cities seeded yet. Please run supabase/seed.sql first.");
    }

    const partnerId = "a0000000-0000-4000-8000-000000000091";
    const shopId = "b0000000-0000-4000-8000-000000000091";

    await admin.from("partner_profiles").upsert({
      id: partnerId,
      owner_user_id: actor.id,
      business_name: "SwarnaBhumi Verified Swarna Desk",
      partner_type: "gold_shop",
      vertical: "swarna",
      city_id: fallbackCity.id,
      district_id: fallbackCity.district_id,
      address: "Curated Flagship Desk, Odisha",
      phone: actor.phone || "+91-9437000009",
      email: actor.email,
      approval_status: "approved",
      verification_badge: "verified_business",
    });

    await admin.from("gold_shops").upsert({
      id: shopId,
      partner_id: partnerId,
      name: "SwarnaBhumi Flagship Curated Jewellery",
      slug: "swarnabhumi-curated-jewellery",
      district_id: fallbackCity.district_id,
      city_id: fallbackCity.id,
      address: "Curated Flagship Desk, Odisha",
      phone: actor.phone || "+91-9437000009",
      base_making_charge_pct: 8.0,
      is_published: true,
      verification_status: "verified_seller",
    });
    return shopId;
  }

  if (requestedShopId) {
    const found = await queryOne<{ id: string }>(
      `SELECT id FROM public.gold_shops WHERE id = $1`,
      [requestedShopId]
    );
    if (!found) throw new HttpError(404, "Selected gold showroom not found.");
    return found.id;
  }

  const first = await queryOne<{ id: string }>(
    `SELECT id FROM public.gold_shops ORDER BY created_at ASC LIMIT 1`
  );
  if (first) return first.id;

  const city = await queryOne<{ id: string; district_id: string }>(
    `SELECT id, district_id FROM public.cities ORDER BY is_operational DESC LIMIT 1`
  );
  if (!city) throw new HttpError(400, "No cities found in geography hierarchy.");

  const pg = await getLocalPg();
  const partnerId = randomUUID();
  const shopId = randomUUID();
  await pg.query(
    `INSERT INTO public.partner_profiles (
       id, owner_user_id, business_name, partner_type, vertical, city_id, district_id,
       address, phone, email, approval_status, verification_badge
     ) VALUES ($1,$2,'SwarnaBhumi Verified Swarna Desk','gold_shop','swarna',$3,$4,'Curated Flagship Desk, Odisha',$5,$6,'approved','verified_business')`,
    [partnerId, actor.id, city.id, city.district_id, actor.phone || "+91-9437000009", actor.email]
  );
  await pg.query(
    `INSERT INTO public.gold_shops (
       id, partner_id, name, slug, district_id, city_id, address, phone,
       base_making_charge_pct, is_published, verification_status
     ) VALUES ($1,$2,'SwarnaBhumi Flagship Curated Jewellery',$3,$4,$5,'Curated Flagship Desk, Odisha',$6,8.0,true,'verified_seller')`,
    [shopId, partnerId, slugify("swarnabhumi-curated-jewellery"), city.district_id, city.id, actor.phone || "+91-9437000009"]
  );
  return shopId;
}

export async function getSwarnaAdminOverview() {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const [
      { data: products },
      { data: categories },
      { data: shops },
      { data: schemes },
      { data: leads },
      { data: appointments },
      { data: rates },
      { data: emailLogs },
    ] = await Promise.all([
      supabase
        .from("jewellery_products")
        .select("*, jewellery_categories(name, slug), gold_shops(name, cities(name))")
        .order("updated_at", { ascending: false }),
      supabase.from("jewellery_categories").select("*").order("display_order"),
      supabase.from("gold_shops").select("*, cities(name)").order("name"),
      supabase.from("gold_schemes").select("*, gold_shops(name)").order("created_at", { ascending: false }),
      supabase
        .from("leads")
        .select("*, cities(name), jewellery_products(name), gold_shops(name)")
        .eq("vertical", "swarna")
        .order("last_activity_at", { ascending: false }),
      supabase
        .from("showroom_appointments")
        .select("*, gold_shops(name), jewellery_products(name)")
        .order("scheduled_at", { ascending: false })
        .limit(50),
      supabase.from("gold_rate_history").select("*").eq("is_current", true),
      supabase
        .from("email_logs")
        .select("*")
        .eq("vertical", "swarna")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    const mappedProducts = (products ?? []).map((p: Record<string, unknown>) => {
      const cat = (p.jewellery_categories as Record<string, unknown>) ?? {};
      const sh = (p.gold_shops as Record<string, unknown>) ?? {};
      const ct = (sh.cities as Record<string, unknown>) ?? {};
      return {
        ...p,
        category_name: String(cat.name ?? ""),
        shop_name: String(sh.name ?? ""),
        city_name: String(ct.name ?? ""),
      };
    });

    const prodList = mappedProducts as Array<Record<string, unknown>>;
    const leadList = (leads ?? []) as Array<Record<string, unknown>>;
    const statusMap = new Map<string, number>();
    for (const l of leadList) {
      const st = String(l.status || "NEW");
      statusMap.set(st, (statusMap.get(st) ?? 0) + 1);
    }

    return {
      analytics: {
        totalProducts: prodList.length,
        publishedProducts: prodList.filter(
          (p) => p.listing_status === "published" && p.is_active !== false
        ).length,
        draftProducts: prodList.filter((p) => p.listing_status === "draft").length,
        archivedProducts: prodList.filter(
          (p) => p.listing_status === "archived" || p.is_active === false
        ).length,
        outOfStockProducts: prodList.filter((p) => p.stock_status === "out_of_stock").length,
        activeSchemes: (schemes ?? []).filter((s: Record<string, unknown>) => Boolean(s.is_active))
          .length,
        totalLeads: leadList.length,
        scheduledAppointments: (appointments ?? []).filter(
          (a: Record<string, unknown>) => a.status === "requested" || a.status === "confirmed"
        ).length,
      },
      leadFunnel: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      products: mappedProducts,
      categories: categories ?? [],
      shops: (shops ?? []).map((s: Record<string, unknown>) => ({
        ...s,
        city_name: String(((s.cities as Record<string, unknown>) ?? {}).name ?? ""),
      })),
      schemes: (schemes ?? []).map((sc: Record<string, unknown>) => ({
        ...sc,
        shop_name: String(((sc.gold_shops as Record<string, unknown>) ?? {}).name ?? ""),
      })),
      leads: leadList.map((l) => ({
        ...l,
        city_name: String(((l.cities as Record<string, unknown>) ?? {}).name ?? ""),
        product_name: String(((l.jewellery_products as Record<string, unknown>) ?? {}).name ?? ""),
        shop_name: String(((l.gold_shops as Record<string, unknown>) ?? {}).name ?? ""),
      })),
      appointments: appointments ?? [],
      currentRates: rates ?? [],
      emailLogs: emailLogs ?? [],
    };
  }

  const products = await queryRows<Record<string, unknown>>(
    `SELECT jp.*, jc.name AS category_name, gs.name AS shop_name, c.name AS city_name
     FROM public.jewellery_products jp
     JOIN public.jewellery_categories jc ON jc.id = jp.category_id
     JOIN public.gold_shops gs ON gs.id = jp.shop_id
     JOIN public.cities c ON c.id = gs.city_id
     ORDER BY jp.updated_at DESC`
  );
  const categories = await queryRows(
    `SELECT * FROM public.jewellery_categories ORDER BY display_order, name`
  );
  const shops = await queryRows(
    `SELECT gs.*, c.name AS city_name
     FROM public.gold_shops gs
     JOIN public.cities c ON c.id = gs.city_id
     ORDER BY gs.name`
  );
  const schemes = await queryRows<Record<string, unknown>>(
    `SELECT sc.*, gs.name AS shop_name
     FROM public.gold_schemes sc
     JOIN public.gold_shops gs ON gs.id = sc.shop_id
     ORDER BY sc.created_at DESC`
  );
  const leads = await queryRows<Record<string, unknown>>(
    `SELECT l.*, c.name AS city_name, jp.name AS product_name, gs.name AS shop_name
     FROM public.leads l
     LEFT JOIN public.cities c ON c.id = l.city_id
     LEFT JOIN public.jewellery_products jp ON jp.id = l.jewellery_product_id
     LEFT JOIN public.gold_shops gs ON gs.id = l.gold_shop_id
     WHERE l.vertical = 'swarna'
     ORDER BY l.last_activity_at DESC`
  );
  const appointments = await queryRows<Record<string, unknown>>(
    `SELECT sa.*, gs.name AS shop_name, jp.name AS product_name
     FROM public.showroom_appointments sa
     JOIN public.gold_shops gs ON gs.id = sa.gold_shop_id
     LEFT JOIN public.jewellery_products jp ON jp.id = sa.jewellery_product_id
     ORDER BY sa.scheduled_at DESC LIMIT 50`
  );
  const currentRates = await queryRows(
    `SELECT * FROM public.gold_rate_history WHERE is_current = true
     ORDER BY CASE purity WHEN '24K' THEN 1 WHEN '22K' THEN 2 ELSE 3 END`
  );
  const emailLogs = await queryRows(
    `SELECT * FROM public.email_logs WHERE vertical = 'swarna' ORDER BY created_at DESC LIMIT 50`
  );

  const statusMap = new Map<string, number>();
  for (const l of leads) {
    const st = String(l.status || "NEW");
    statusMap.set(st, (statusMap.get(st) ?? 0) + 1);
  }

  return {
    analytics: {
      totalProducts: products.length,
      publishedProducts: products.filter(
        (p) => p.listing_status === "published" && p.is_active !== false
      ).length,
      draftProducts: products.filter((p) => p.listing_status === "draft").length,
      archivedProducts: products.filter(
        (p) => p.listing_status === "archived" || p.is_active === false
      ).length,
      outOfStockProducts: products.filter((p) => p.stock_status === "out_of_stock").length,
      activeSchemes: schemes.filter((s) => Boolean(s.is_active)).length,
      totalLeads: leads.length,
      scheduledAppointments: appointments.filter(
        (a) => a.status === "requested" || a.status === "confirmed"
      ).length,
    },
    leadFunnel: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    products,
    categories,
    shops,
    schemes,
    leads,
    appointments,
    currentRates,
    emailLogs,
  };
}

export async function createSwarnaAdminProduct(
  actor: SessionUser,
  input: z.infer<typeof swarnaAdminProductSchema>
) {
  if (input.netGoldWeightG > input.grossWeightG) {
    throw new HttpError(400, "Net gold weight cannot exceed gross weight.");
  }

  const shopId = await resolveTargetSwarnaShopId(actor, input.shopId);
  const id = randomUUID();
  const slug = slugify(input.name);
  const isPublished = input.listingStatus === "published";
  const isActive = input.listingStatus !== "archived";
  const verificationStatus = isPublished ? "approved" : "pending_review";
  const imageUrls = input.imageUrls.length > 0 ? input.imageUrls : ["/images/swarna-necklace.svg"];

  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("jewellery_products")
      .insert({
        id,
        shop_id: shopId,
        category_id: input.categoryId,
        name: input.name,
        slug,
        sku: input.sku ?? null,
        description: input.description ?? null,
        purity: input.purity,
        gross_weight_g: input.grossWeightG,
        net_gold_weight_g: input.netGoldWeightG,
        stone_weight_g: input.stoneWeightG,
        making_charge_type: input.makingChargeType,
        making_charge_value: input.makingChargeValue,
        wastage_pct: input.wastagePct,
        stone_charges_inr: input.stoneChargesInr,
        gst_pct: input.gstPct,
        huid_code: input.huidCode ?? null,
        stock_status: input.stockStatus,
        image_urls: imageUrls,
        is_featured: input.isFeatured,
        is_published: isPublished,
        verification_status: verificationStatus,
        listing_status: input.listingStatus,
        is_active: isActive,
        archived_at: isActive ? null : new Date().toISOString(),
        updated_by: actor.id,
      })
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);

    await writeAuditLog({
      actorId: actor.id,
      action: `jewellery_product_created_${input.listingStatus}`,
      entityType: "jewellery_product",
      entityId: id,
      details: { name: input.name, listingStatus: input.listingStatus },
    });
    return data;
  }

  const pg = await getLocalPg();
  await pg.query(
    `INSERT INTO public.jewellery_products (
       id, shop_id, category_id, name, slug, sku, description, purity, gross_weight_g, net_gold_weight_g,
       stone_weight_g, making_charge_type, making_charge_value, wastage_pct, stone_charges_inr, gst_pct,
       huid_code, stock_status, image_urls, is_featured, is_published, verification_status,
       listing_status, is_active, archived_at, updated_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20,$21,$22,$23,$24,$25,$26)`,
    [
      id,
      shopId,
      input.categoryId,
      input.name,
      slug,
      input.sku ?? null,
      input.description ?? null,
      input.purity,
      input.grossWeightG,
      input.netGoldWeightG,
      input.stoneWeightG,
      input.makingChargeType,
      input.makingChargeValue,
      input.wastagePct,
      input.stoneChargesInr,
      input.gstPct,
      input.huidCode ?? null,
      input.stockStatus,
      JSON.stringify(imageUrls),
      input.isFeatured,
      isPublished,
      verificationStatus,
      input.listingStatus,
      isActive,
      isActive ? null : new Date().toISOString(),
      actor.id,
    ]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: `jewellery_product_created_${input.listingStatus}`,
    entityType: "jewellery_product",
    entityId: id,
    details: { name: input.name, listingStatus: input.listingStatus },
  });

  return queryOne(`SELECT * FROM public.jewellery_products WHERE id = $1`, [id]);
}

export async function updateSwarnaAdminProduct(
  actor: SessionUser,
  id: string,
  input: z.infer<typeof swarnaAdminProductPatchSchema>
) {
  const nextListingStatus = input.listingStatus;
  const patchObj: Record<string, unknown> = { updated_by: actor.id };

  if (input.name !== undefined) patchObj.name = input.name;
  if (input.categoryId !== undefined) patchObj.category_id = input.categoryId;
  if (input.shopId !== undefined) patchObj.shop_id = input.shopId;
  if (input.sku !== undefined) patchObj.sku = input.sku;
  if (input.description !== undefined) patchObj.description = input.description;
  if (input.purity !== undefined) patchObj.purity = input.purity;
  if (input.grossWeightG !== undefined) patchObj.gross_weight_g = input.grossWeightG;
  if (input.netGoldWeightG !== undefined) patchObj.net_gold_weight_g = input.netGoldWeightG;
  if (input.stoneWeightG !== undefined) patchObj.stone_weight_g = input.stoneWeightG;
  if (input.makingChargeType !== undefined) patchObj.making_charge_type = input.makingChargeType;
  if (input.makingChargeValue !== undefined) patchObj.making_charge_value = input.makingChargeValue;
  if (input.wastagePct !== undefined) patchObj.wastage_pct = input.wastagePct;
  if (input.stoneChargesInr !== undefined) patchObj.stone_charges_inr = input.stoneChargesInr;
  if (input.gstPct !== undefined) patchObj.gst_pct = input.gstPct;
  if (input.huidCode !== undefined) patchObj.huid_code = input.huidCode;
  if (input.stockStatus !== undefined) patchObj.stock_status = input.stockStatus;
  if (input.isFeatured !== undefined) patchObj.is_featured = input.isFeatured;
  if (input.imageUrls !== undefined && input.imageUrls.length > 0) {
    patchObj.image_urls = input.imageUrls;
  }

  if (nextListingStatus !== undefined) {
    patchObj.listing_status = nextListingStatus;
    patchObj.is_published = nextListingStatus === "published";
    patchObj.verification_status =
      nextListingStatus === "published" ? "approved" : "pending_review";
    patchObj.is_active = nextListingStatus !== "archived";
    patchObj.archived_at =
      nextListingStatus === "archived" ? new Date().toISOString() : null;
  } else if (input.isActive !== undefined) {
    patchObj.is_active = input.isActive;
    if (!input.isActive) {
      patchObj.listing_status = "archived";
      patchObj.is_published = false;
      patchObj.archived_at = new Date().toISOString();
    }
  }

  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("jewellery_products")
      .update(patchObj)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new HttpError(400, error.message);
    if (!data) throw new HttpError(404, "Jewellery product not found.");

    await writeAuditLog({
      actorId: actor.id,
      action: "jewellery_product_updated",
      entityType: "jewellery_product",
      entityId: id,
      details: patchObj,
    });
    return data;
  }

  const existing = await queryOne<Record<string, unknown>>(
    `SELECT * FROM public.jewellery_products WHERE id = $1`,
    [id]
  );
  if (!existing) throw new HttpError(404, "Jewellery product not found.");

  const nextGross = Number(patchObj.gross_weight_g ?? existing.gross_weight_g);
  const nextNet = Number(patchObj.net_gold_weight_g ?? existing.net_gold_weight_g);
  if (nextNet > nextGross) {
    throw new HttpError(400, "Net gold weight cannot exceed gross weight.");
  }

  const keys = Object.keys(patchObj);
  const assignments = keys.map((k, idx) =>
    k === "image_urls" ? `${k} = $${idx + 1}::jsonb` : `${k} = $${idx + 1}`
  );
  const values = keys.map((k) => (k === "image_urls" ? JSON.stringify(patchObj[k]) : patchObj[k]));
  values.push(id);

  await executeSql(
    `UPDATE public.jewellery_products SET ${assignments.join(", ")} WHERE id = $${values.length}`,
    values
  );

  await writeAuditLog({
    actorId: actor.id,
    action: "jewellery_product_updated",
    entityType: "jewellery_product",
    entityId: id,
    details: patchObj,
  });

  return queryOne(`SELECT * FROM public.jewellery_products WHERE id = $1`, [id]);
}

export async function createSwarnaAdminCategory(
  actor: SessionUser,
  input: z.infer<typeof swarnaCategorySchema>
) {
  const id = randomUUID();
  const slug = slugify(input.name);
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("jewellery_categories")
      .insert({
        id,
        name: input.name,
        slug,
        description: input.description ?? null,
        display_order: input.displayOrder,
        is_active: true,
      })
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);
    await writeAuditLog({
      actorId: actor.id,
      action: "jewellery_category_created",
      entityType: "jewellery_category",
      entityId: id,
      details: { name: input.name },
    });
    return data;
  }

  await executeSql(
    `INSERT INTO public.jewellery_categories (id, name, slug, description, display_order, is_active)
     VALUES ($1,$2,$3,$4,$5,true)`,
    [id, input.name, slug, input.description ?? null, input.displayOrder]
  );
  await writeAuditLog({
    actorId: actor.id,
    action: "jewellery_category_created",
    entityType: "jewellery_category",
    entityId: id,
    details: { name: input.name },
  });
  return queryOne(`SELECT * FROM public.jewellery_categories WHERE id = $1`, [id]);
}

export async function toggleSwarnaCategoryStatus(
  actor: SessionUser,
  categoryId: string,
  isActive: boolean
) {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("jewellery_categories")
      .update({ is_active: isActive })
      .eq("id", categoryId)
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);
    await writeAuditLog({
      actorId: actor.id,
      action: "jewellery_category_toggled",
      entityType: "jewellery_category",
      entityId: categoryId,
      details: { isActive },
    });
    return data;
  }

  await executeSql(`UPDATE public.jewellery_categories SET is_active = $1 WHERE id = $2`, [
    isActive,
    categoryId,
  ]);
  await writeAuditLog({
    actorId: actor.id,
    action: "jewellery_category_toggled",
    entityType: "jewellery_category",
    entityId: categoryId,
    details: { isActive },
  });
  return queryOne(`SELECT * FROM public.jewellery_categories WHERE id = $1`, [categoryId]);
}

export async function createSwarnaAdminScheme(
  actor: SessionUser,
  input: z.infer<typeof swarnaSchemeSchema>
) {
  const shopId = await resolveTargetSwarnaShopId(actor, input.shopId);
  const id = randomUUID();
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("gold_schemes")
      .insert({
        id,
        shop_id: shopId,
        title: input.title,
        duration_months: input.durationMonths,
        min_monthly_inr: input.minMonthlyInr,
        bonus_benefit: input.bonusBenefit,
        terms_summary: input.termsSummary,
        is_active: input.isActive,
      })
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);
    await writeAuditLog({
      actorId: actor.id,
      action: "gold_scheme_created",
      entityType: "gold_scheme",
      entityId: id,
    });
    return data;
  }

  await executeSql(
    `INSERT INTO public.gold_schemes (id, shop_id, title, duration_months, min_monthly_inr, bonus_benefit, terms_summary, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      shopId,
      input.title,
      input.durationMonths,
      input.minMonthlyInr,
      input.bonusBenefit,
      input.termsSummary,
      input.isActive,
    ]
  );
  await writeAuditLog({
    actorId: actor.id,
    action: "gold_scheme_created",
    entityType: "gold_scheme",
    entityId: id,
  });
  return queryOne(`SELECT * FROM public.gold_schemes WHERE id = $1`, [id]);
}

export async function toggleSwarnaSchemeStatus(
  actor: SessionUser,
  schemeId: string,
  isActive: boolean
) {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("gold_schemes")
      .update({ is_active: isActive })
      .eq("id", schemeId)
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);
    await writeAuditLog({
      actorId: actor.id,
      action: "gold_scheme_updated",
      entityType: "gold_scheme",
      entityId: schemeId,
      details: { isActive },
    });
    return data;
  }

  await executeSql(`UPDATE public.gold_schemes SET is_active = $1 WHERE id = $2`, [
    isActive,
    schemeId,
  ]);
  await writeAuditLog({
    actorId: actor.id,
    action: "gold_scheme_updated",
    entityType: "gold_scheme",
    entityId: schemeId,
    details: { isActive },
  });
  return queryOne(`SELECT * FROM public.gold_schemes WHERE id = $1`, [schemeId]);
}

// ---------------------------------------------------------------------------
// BHUMI-ADMIN REPOSITORY (Strictly isolated to Bhumi vertical)
// ---------------------------------------------------------------------------
async function resolveTargetBhumiPartnerId(
  actor: SessionUser,
  requestedPartnerId?: string
): Promise<string> {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    if (requestedPartnerId) {
      const { data: partner } = await supabase
        .from("partner_profiles")
        .select("id")
        .eq("id", requestedPartnerId)
        .in("vertical", ["bhumi", "both"])
        .maybeSingle();
      if (!partner) throw new HttpError(404, "Selected Bhumi partner profile not found.");
      return partner.id;
    }

    const { data: existing } = await supabase
      .from("partner_profiles")
      .select("id")
      .in("vertical", ["bhumi", "both"])
      .eq("approval_status", "approved")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (existing) return existing.id;

    const admin = createSupabaseAdminClient();
    const partnerId = "a0000000-0000-4000-8000-000000000092";
    await admin.from("partner_profiles").upsert({
      id: partnerId,
      owner_user_id: actor.id,
      business_name: "SwarnaBhumi Verified Bhumi Desk",
      partner_type: "builder",
      vertical: "bhumi",
      address: "Curated Real Estate Desk, Odisha",
      phone: actor.phone || "+91-9437000010",
      email: actor.email,
      approval_status: "approved",
      verification_badge: "verified_business",
    });
    return partnerId;
  }

  if (requestedPartnerId) {
    const found = await queryOne<{ id: string }>(
      `SELECT id FROM public.partner_profiles WHERE id = $1 AND vertical IN ('bhumi','both')`,
      [requestedPartnerId]
    );
    if (!found) throw new HttpError(404, "Selected Bhumi partner not found.");
    return found.id;
  }

  const first = await queryOne<{ id: string }>(
    `SELECT id FROM public.partner_profiles WHERE vertical IN ('bhumi','both') AND approval_status = 'approved' ORDER BY created_at ASC LIMIT 1`
  );
  if (first) return first.id;

  const partnerId = randomUUID();
  await executeSql(
    `INSERT INTO public.partner_profiles (
       id, owner_user_id, business_name, partner_type, vertical, address, phone, email,
       approval_status, verification_badge
     ) VALUES ($1,$2,'SwarnaBhumi Verified Bhumi Desk','builder','bhumi','Curated Real Estate Desk, Odisha',$3,$4,'approved','verified_business')`,
    [partnerId, actor.id, actor.phone || "+91-9437000010", actor.email]
  );
  return partnerId;
}

export async function getBhumiAdminOverview() {
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const [
      { data: properties },
      { data: partners },
      { data: states },
      { data: districts },
      { data: cities },
      { data: localities },
      { data: leads },
      { data: siteVisits },
      { data: emailLogs },
    ] = await Promise.all([
      supabase
        .from("properties")
        .select("*, cities(name), districts(name), localities(name), partner_profiles(business_name), property_amenities(amenity_name)")
        .order("updated_at", { ascending: false }),
      supabase
        .from("partner_profiles")
        .select("id, business_name, partner_type, approval_status")
        .in("vertical", ["bhumi", "both"])
        .order("business_name"),
      supabase.from("states").select("*").order("name"),
      supabase.from("districts").select("*").order("name"),
      supabase.from("cities").select("*, districts(name)").order("name"),
      supabase.from("localities").select("*, cities(name)").order("name"),
      supabase
        .from("leads")
        .select("*, cities(name), properties(title)")
        .eq("vertical", "bhumi")
        .order("last_activity_at", { ascending: false }),
      supabase
        .from("site_visits")
        .select("*, properties(title)")
        .order("scheduled_at", { ascending: false })
        .limit(50),
      supabase
        .from("email_logs")
        .select("*")
        .eq("vertical", "bhumi")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    const mappedProperties = (properties ?? []).map((p: Record<string, unknown>) => ({
      ...p,
      city_name: String(((p.cities as Record<string, unknown>) ?? {}).name ?? ""),
      district_name: String(((p.districts as Record<string, unknown>) ?? {}).name ?? ""),
      locality_name: ((p.localities as Record<string, unknown>) ?? {}).name ?? null,
      partner_name: String(((p.partner_profiles as Record<string, unknown>) ?? {}).business_name ?? ""),
      amenities: Array.isArray(p.property_amenities)
        ? (p.property_amenities as Array<{ amenity_name: string }>).map((a) => a.amenity_name)
        : [],
    }));

    const propList = mappedProperties as Array<Record<string, unknown>>;
    const leadList = (leads ?? []) as Array<Record<string, unknown>>;
    const statusMap = new Map<string, number>();
    for (const l of leadList) {
      const st = String(l.status || "NEW");
      statusMap.set(st, (statusMap.get(st) ?? 0) + 1);
    }

    return {
      analytics: {
        totalProperties: propList.length,
        publishedProperties: propList.filter(
          (p) => p.listing_status === "published" && p.is_active !== false && p.availability_status !== "inactive"
        ).length,
        draftProperties: propList.filter((p) => p.listing_status === "draft").length,
        archivedProperties: propList.filter(
          (p) => p.listing_status === "archived" || p.is_active === false
        ).length,
        bookedOrSoldProperties: propList.filter(
          (p) => p.availability_status === "booked" || p.availability_status === "sold"
        ).length,
        totalLeads: leadList.length,
        scheduledVisits: (siteVisits ?? []).filter(
          (v: Record<string, unknown>) => v.status === "requested" || v.status === "confirmed"
        ).length,
      },
      leadFunnel: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      properties: mappedProperties,
      partners: partners ?? [],
      geography: {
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
      },
      leads: leadList.map((l) => ({
        ...l,
        city_name: String(((l.cities as Record<string, unknown>) ?? {}).name ?? ""),
        property_title: String(((l.properties as Record<string, unknown>) ?? {}).title ?? ""),
      })),
      siteVisits: siteVisits ?? [],
      emailLogs: emailLogs ?? [],
    };
  }

  const properties = await queryRows<Record<string, unknown>>(
    `SELECT p.*, c.name AS city_name, d.name AS district_name, l.name AS locality_name,
            pp.business_name AS partner_name,
            COALESCE(
              (SELECT json_agg(pa.amenity_name) FROM public.property_amenities pa WHERE pa.property_id = p.id),
              '[]'::json
            ) AS amenities
     FROM public.properties p
     JOIN public.cities c ON c.id = p.city_id
     JOIN public.districts d ON d.id = p.district_id
     LEFT JOIN public.localities l ON l.id = p.locality_id
     JOIN public.partner_profiles pp ON pp.id = p.partner_id
     ORDER BY p.updated_at DESC`
  );
  const partners = await queryRows(
    `SELECT id, business_name, partner_type, approval_status
     FROM public.partner_profiles WHERE vertical IN ('bhumi','both') ORDER BY business_name`
  );
  const states = await queryRows(`SELECT * FROM public.states ORDER BY name`);
  const districts = await queryRows(`SELECT * FROM public.districts ORDER BY name`);
  const cities = await queryRows(
    `SELECT c.*, d.name AS district_name FROM public.cities c JOIN public.districts d ON d.id = c.district_id ORDER BY c.name`
  );
  const localities = await queryRows(
    `SELECT l.*, c.name AS city_name FROM public.localities l JOIN public.cities c ON c.id = l.city_id ORDER BY l.name`
  );
  const leads = await queryRows<Record<string, unknown>>(
    `SELECT l.*, c.name AS city_name, p.title AS property_title
     FROM public.leads l
     LEFT JOIN public.cities c ON c.id = l.city_id
     LEFT JOIN public.properties p ON p.id = l.property_id
     WHERE l.vertical = 'bhumi'
     ORDER BY l.last_activity_at DESC`
  );
  const siteVisits = await queryRows<Record<string, unknown>>(
    `SELECT sv.*, p.title AS property_title
     FROM public.site_visits sv
     JOIN public.properties p ON p.id = sv.property_id
     ORDER BY sv.scheduled_at DESC LIMIT 50`
  );
  const emailLogs = await queryRows(
    `SELECT * FROM public.email_logs WHERE vertical = 'bhumi' ORDER BY created_at DESC LIMIT 50`
  );

  const statusMap = new Map<string, number>();
  for (const l of leads) {
    const st = String(l.status || "NEW");
    statusMap.set(st, (statusMap.get(st) ?? 0) + 1);
  }

  return {
    analytics: {
      totalProperties: properties.length,
      publishedProperties: properties.filter(
        (p) => p.listing_status === "published" && p.is_active !== false && p.availability_status !== "inactive"
      ).length,
      draftProperties: properties.filter((p) => p.listing_status === "draft").length,
      archivedProperties: properties.filter(
        (p) => p.listing_status === "archived" || p.is_active === false
      ).length,
      bookedOrSoldProperties: properties.filter(
        (p) => p.availability_status === "booked" || p.availability_status === "sold"
      ).length,
      totalLeads: leads.length,
      scheduledVisits: siteVisits.filter(
        (v) => v.status === "requested" || v.status === "confirmed"
      ).length,
    },
    leadFunnel: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    properties,
    partners,
    geography: { states, districts, cities, localities },
    leads,
    siteVisits,
    emailLogs,
  };
}

export async function createBhumiAdminProperty(
  actor: SessionUser,
  input: z.infer<typeof bhumiAdminPropertySchema>
) {
  const partnerId = await resolveTargetBhumiPartnerId(actor, input.partnerId);

  if (input.listingStatus === "published") {
    const compliance = evaluatePropertyPublishCompliance({
      propertyType: input.propertyType,
      reraApplicable: input.reraApplicable,
      reraNumber: input.reraNumber ?? null,
      reraValidUntil: input.reraValidUntil ?? null,
      reraExemptionNote: input.reraExemptionNote ?? null,
      documentReviewStatus: input.documentReviewStatus,
      partnerApprovalStatus: "approved",
    });
    if (!compliance.allowedToPublish) {
      throw new HttpError(400, compliance.reasons.join(" "), { reasons: compliance.reasons });
    }
  }

  const id = randomUUID();
  const slug = slugify(input.title);
  const pricePerSqft = Math.round((input.totalPriceInr / input.areaSqft) * 100) / 100;
  const isActive = input.listingStatus !== "archived";
  const imageUrls = input.imageUrls.length > 0 ? input.imageUrls : ["/images/bhumi-plot.svg"];

  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("properties")
      .insert({
        id,
        partner_id: partnerId,
        builder_id: input.builderId ?? null,
        title: input.title,
        slug,
        property_type: input.propertyType,
        description: input.description,
        state_id: input.stateId,
        district_id: input.districtId,
        city_id: input.cityId,
        locality_id: input.localityId ?? null,
        address_line: input.addressLine,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        total_price_inr: input.totalPriceInr,
        area_sqft: input.areaSqft,
        price_per_sqft_inr: pricePerSqft,
        dimensions: input.dimensions ?? null,
        facing: input.facing ?? null,
        road_access: input.roadAccess ?? null,
        water_available: input.waterAvailable,
        electricity_available: input.electricityAvailable,
        availability_status: input.availabilityStatus,
        rera_applicable: input.reraApplicable,
        rera_number: input.reraNumber ?? null,
        rera_valid_until: input.reraValidUntil ?? null,
        rera_exemption_note: input.reraExemptionNote ?? null,
        document_review_status: input.documentReviewStatus,
        verification_limitations:
          input.verificationLimitations ||
          "Platform document checks do not constitute legal title clearance; buyers should perform independent legal verification.",
        listing_status: input.listingStatus,
        is_active: isActive,
        archived_at: isActive ? null : new Date().toISOString(),
        image_urls: imageUrls,
        is_featured: input.isFeatured,
        updated_by: actor.id,
      })
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);

    if (input.amenities && input.amenities.length > 0) {
      await supabase.from("property_amenities").insert(
        input.amenities.map((amenity_name) => ({ property_id: id, amenity_name }))
      );
    }

    await writeAuditLog({
      actorId: actor.id,
      action: `property_created_${input.listingStatus}`,
      entityType: "property",
      entityId: id,
      details: { title: input.title, listingStatus: input.listingStatus },
    });
    return data;
  }

  const pg = await getLocalPg();
  await pg.exec("BEGIN");
  try {
    await pg.query(
      `INSERT INTO public.properties (
         id, partner_id, builder_id, title, slug, property_type, description,
         state_id, district_id, city_id, locality_id, address_line, latitude, longitude,
         total_price_inr, area_sqft, price_per_sqft_inr, dimensions, facing, road_access,
         water_available, electricity_available, availability_status,
         rera_applicable, rera_number, rera_valid_until, rera_exemption_note,
         document_review_status, verification_limitations, listing_status,
         is_active, archived_at, image_urls, is_featured, updated_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33::jsonb,$34,$35)`,
      [
        id,
        partnerId,
        input.builderId ?? null,
        input.title,
        slug,
        input.propertyType,
        input.description,
        input.stateId,
        input.districtId,
        input.cityId,
        input.localityId ?? null,
        input.addressLine,
        input.latitude ?? null,
        input.longitude ?? null,
        input.totalPriceInr,
        input.areaSqft,
        pricePerSqft,
        input.dimensions ?? null,
        input.facing ?? null,
        input.roadAccess ?? null,
        input.waterAvailable,
        input.electricityAvailable,
        input.availabilityStatus,
        input.reraApplicable,
        input.reraNumber ?? null,
        input.reraValidUntil ?? null,
        input.reraExemptionNote ?? null,
        input.documentReviewStatus,
        input.verificationLimitations ||
          "Platform document checks do not constitute legal title clearance; buyers should perform independent legal verification.",
        input.listingStatus,
        isActive,
        isActive ? null : new Date().toISOString(),
        JSON.stringify(imageUrls),
        input.isFeatured,
        actor.id,
      ]
    );

    for (const amenity of input.amenities ?? []) {
      await pg.query(
        `INSERT INTO public.property_amenities (property_id, amenity_name) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [id, amenity]
      );
    }

    await pg.exec("COMMIT");
  } catch (err) {
    await pg.exec("ROLLBACK");
    throw err;
  }

  await writeAuditLog({
    actorId: actor.id,
    action: `property_created_${input.listingStatus}`,
    entityType: "property",
    entityId: id,
    details: { title: input.title, listingStatus: input.listingStatus },
  });

  return queryOne(`SELECT * FROM public.properties WHERE id = $1`, [id]);
}

export async function updateBhumiAdminProperty(
  actor: SessionUser,
  id: string,
  input: z.infer<typeof bhumiAdminPropertyPatchSchema>
) {
  let current: Record<string, unknown> | null = null;
  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.from("properties").select("*").eq("id", id).maybeSingle();
    current = data;
  } else {
    current = await queryOne(`SELECT * FROM public.properties WHERE id = $1`, [id]);
  }
  if (!current) throw new HttpError(404, "Property not found.");

  const nextStatus = input.listingStatus ?? String(current.listing_status);
  const nextReraApplicable = input.reraApplicable ?? Boolean(current.rera_applicable);
  const nextReraNo =
    input.reraNumber !== undefined ? input.reraNumber : (current.rera_number as string | null);
  const nextReraValidUntil =
    input.reraValidUntil !== undefined
      ? input.reraValidUntil
      : (current.rera_valid_until as string | null);
  const nextReraExemption =
    input.reraExemptionNote !== undefined
      ? input.reraExemptionNote
      : (current.rera_exemption_note as string | null);
  const nextDocReview =
    input.documentReviewStatus ?? String(current.document_review_status);
  const nextType = input.propertyType ?? String(current.property_type);

  if (nextStatus === "published") {
    const compliance = evaluatePropertyPublishCompliance({
      propertyType: nextType,
      reraApplicable: nextReraApplicable,
      reraNumber: nextReraNo,
      reraValidUntil: nextReraValidUntil,
      reraExemptionNote: nextReraExemption,
      documentReviewStatus: nextDocReview,
      partnerApprovalStatus: "approved",
    });
    if (!compliance.allowedToPublish) {
      throw new HttpError(400, compliance.reasons.join(" "), { reasons: compliance.reasons });
    }
  }

  const totalPrice = Number(input.totalPriceInr ?? current.total_price_inr);
  const areaSqft = Number(input.areaSqft ?? current.area_sqft);
  const patchObj: Record<string, unknown> = { updated_by: actor.id };

  if (input.title !== undefined) patchObj.title = input.title;
  if (input.propertyType !== undefined) patchObj.property_type = input.propertyType;
  if (input.description !== undefined) patchObj.description = input.description;
  if (input.stateId !== undefined) patchObj.state_id = input.stateId;
  if (input.districtId !== undefined) patchObj.district_id = input.districtId;
  if (input.cityId !== undefined) patchObj.city_id = input.cityId;
  if (input.localityId !== undefined) patchObj.locality_id = input.localityId;
  if (input.addressLine !== undefined) patchObj.address_line = input.addressLine;
  if (input.latitude !== undefined) patchObj.latitude = input.latitude;
  if (input.longitude !== undefined) patchObj.longitude = input.longitude;
  if (input.totalPriceInr !== undefined || input.areaSqft !== undefined) {
    patchObj.total_price_inr = totalPrice;
    patchObj.area_sqft = areaSqft;
    patchObj.price_per_sqft_inr = Math.round((totalPrice / areaSqft) * 100) / 100;
  }
  if (input.dimensions !== undefined) patchObj.dimensions = input.dimensions;
  if (input.facing !== undefined) patchObj.facing = input.facing;
  if (input.roadAccess !== undefined) patchObj.road_access = input.roadAccess;
  if (input.waterAvailable !== undefined) patchObj.water_available = input.waterAvailable;
  if (input.electricityAvailable !== undefined) {
    patchObj.electricity_available = input.electricityAvailable;
  }
  if (input.availabilityStatus !== undefined) {
    patchObj.availability_status = input.availabilityStatus;
  }
  if (input.documentReviewStatus !== undefined) {
    patchObj.document_review_status = input.documentReviewStatus;
  }
  if (input.reraApplicable !== undefined) patchObj.rera_applicable = input.reraApplicable;
  if (input.reraNumber !== undefined) patchObj.rera_number = input.reraNumber;
  if (input.reraValidUntil !== undefined) patchObj.rera_valid_until = input.reraValidUntil;
  if (input.reraExemptionNote !== undefined) patchObj.rera_exemption_note = input.reraExemptionNote;
  if (input.isFeatured !== undefined) patchObj.is_featured = input.isFeatured;
  if (input.imageUrls !== undefined && input.imageUrls.length > 0) {
    patchObj.image_urls = input.imageUrls;
  }

  if (input.listingStatus !== undefined) {
    patchObj.listing_status = input.listingStatus;
    patchObj.is_active = input.listingStatus !== "archived";
    patchObj.archived_at =
      input.listingStatus === "archived" ? new Date().toISOString() : null;
  } else if (input.isActive !== undefined) {
    patchObj.is_active = input.isActive;
    if (!input.isActive) {
      patchObj.listing_status = "archived";
      patchObj.archived_at = new Date().toISOString();
    }
  }

  if (getBackendMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("properties")
      .update(patchObj)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new HttpError(400, error.message);

    if (input.amenities !== undefined) {
      await supabase.from("property_amenities").delete().eq("property_id", id);
      if (input.amenities.length > 0) {
        await supabase.from("property_amenities").insert(
          input.amenities.map((amenity_name) => ({ property_id: id, amenity_name }))
        );
      }
    }

    await writeAuditLog({
      actorId: actor.id,
      action: "property_updated",
      entityType: "property",
      entityId: id,
      details: patchObj,
    });
    return data;
  }

  const keys = Object.keys(patchObj);
  const assignments = keys.map((k, idx) =>
    k === "image_urls" ? `${k} = $${idx + 1}::jsonb` : `${k} = $${idx + 1}`
  );
  const values = keys.map((k) => (k === "image_urls" ? JSON.stringify(patchObj[k]) : patchObj[k]));
  values.push(id);

  await executeSql(
    `UPDATE public.properties SET ${assignments.join(", ")} WHERE id = $${values.length}`,
    values
  );

  if (input.amenities !== undefined) {
    await executeSql(`DELETE FROM public.property_amenities WHERE property_id = $1`, [id]);
    for (const amenity of input.amenities) {
      await executeSql(
        `INSERT INTO public.property_amenities (property_id, amenity_name) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [id, amenity]
      );
    }
  }

  await writeAuditLog({
    actorId: actor.id,
    action: "property_updated",
    entityType: "property",
    entityId: id,
    details: patchObj,
  });

  return queryOne(`SELECT * FROM public.properties WHERE id = $1`, [id]);
}
