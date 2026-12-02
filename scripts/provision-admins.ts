import { randomUUID } from "node:crypto";
import { hashPassword } from "@/lib/auth/crypto";
import { getBackendMode, getLocalPg } from "@/lib/db/local-pg";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

interface AdminSpec {
  role: "swarna_admin" | "bhumi_admin";
  email: string;
  password: string;
  fullName: string;
  phone: string;
}

function loadSpecs(): AdminSpec[] {
  const swarnaEmail = process.env.SWARNA_ADMIN_EMAIL?.trim();
  const swarnaPass = process.env.SWARNA_ADMIN_PROVISION_PASSWORD?.trim();
  const bhumiEmail = process.env.BHUMI_ADMIN_EMAIL?.trim();
  const bhumiPass = process.env.BHUMI_ADMIN_PROVISION_PASSWORD?.trim();

  if (!swarnaEmail || !swarnaPass || !bhumiEmail || !bhumiPass) {
    throw new Error(
      "Missing required environment variables: SWARNA_ADMIN_EMAIL, SWARNA_ADMIN_PROVISION_PASSWORD, BHUMI_ADMIN_EMAIL, BHUMI_ADMIN_PROVISION_PASSWORD must be set before provisioning."
    );
  }
  if (swarnaEmail.toLowerCase() === bhumiEmail.toLowerCase()) {
    throw new Error("Swarna-Admin and Bhumi-Admin MUST use two distinct email addresses.");
  }
  if (swarnaPass.length < 10 || bhumiPass.length < 10) {
    throw new Error("Admin provisioning passwords must be at least 10 characters long.");
  }

  return [
    {
      role: "swarna_admin",
      email: swarnaEmail.toLowerCase(),
      password: swarnaPass,
      fullName: "Swarna-Admin (Jewellery Operations)",
      phone: "+91-9437000009",
    },
    {
      role: "bhumi_admin",
      email: bhumiEmail.toLowerCase(),
      password: bhumiPass,
      fullName: "Bhumi-Admin (Real Estate Operations)",
      phone: "+91-9437000010",
    },
  ];
}

async function provisionSupabase(specs: AdminSpec[]) {
  const admin = createSupabaseAdminClient();
  const { data: listed, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 500,
  });
  if (listErr) throw listErr;

  for (const spec of specs) {
    let userId = listed.users.find(
      (u) => (u.email || "").toLowerCase() === spec.email
    )?.id;

    if (!userId) {
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email: spec.email,
        password: spec.password,
        email_confirm: true,
        user_metadata: { full_name: spec.fullName },
      });
      if (createErr || !created.user) {
        throw createErr ?? new Error(`Failed creating ${spec.email}`);
      }
      userId = created.user.id;
    } else {
      await admin.auth.admin.updateUserById(userId, {
        password: spec.password,
        email_confirm: true,
        user_metadata: { full_name: spec.fullName },
      });
    }

    const { error: profErr } = await admin.from("profiles").upsert({
      id: userId,
      email: spec.email,
      full_name: spec.fullName,
      phone: spec.phone,
      is_active: true,
    });
    if (profErr) throw new Error(`Failed upserting profile for ${spec.email}: ${profErr.message}`);

    // Enforce strict vertical role separation (clear conflicting roles)
    const { error: delRoleErr } = await admin.from("user_roles").delete().eq("user_id", userId);
    if (delRoleErr) throw new Error(`Failed clearing roles for ${spec.email}: ${delRoleErr.message}`);

    const { error: insRoleErr } = await admin.from("user_roles").insert({
      user_id: userId,
      role: spec.role,
      is_active: true,
    });
    if (insRoleErr) throw new Error(`Failed assigning ${spec.role} to ${spec.email}: ${insRoleErr.message}`);

    // Provision official platform showcase partner/showroom so admin-published listings appear seamlessly
    if (spec.role === "swarna_admin") {
      const partnerId = "a0000000-0000-4000-8000-000000000091";
      const shopId = "b0000000-0000-4000-8000-000000000091";
      const { error: ppErr } = await admin.from("partner_profiles").upsert({
        id: partnerId,
        owner_user_id: userId,
        business_name: "SwarnaBhumi Verified Swarna Desk",
        partner_type: "gold_shop",
        vertical: "swarna",
        address: "Bhubaneswar-Angul Swarna Desk, Odisha",
        phone: spec.phone,
        email: spec.email,
        approval_status: "approved",
        verification_badge: "verified_business",
      });
      if (ppErr) throw new Error(`Failed creating Swarna Desk partner: ${ppErr.message}`);
      const { data: bbsrCity, error: cityErr } = await admin
        .from("cities")
        .select("id, district_id")
        .eq("is_operational", true)
        .limit(1)
        .maybeSingle();
      if (cityErr) throw new Error(`Failed reading operational cities: ${cityErr.message}`);
      if (bbsrCity) {
        const { error: shopErr } = await admin.from("gold_shops").upsert({
          id: shopId,
          partner_id: partnerId,
          name: "SwarnaBhumi Flagship Curated Jewellery",
          slug: "swarnabhumi-curated-jewellery",
          district_id: bbsrCity.district_id,
          city_id: bbsrCity.id,
          address: "Curated Flagship Desk, Odisha",
          phone: spec.phone,
          base_making_charge_pct: 8.0,
          is_published: true,
          verification_status: "verified_seller",
        });
        if (shopErr) throw new Error(`Failed creating Flagship Swarna shop: ${shopErr.message}`);
      }
    } else {
      const partnerId = "a0000000-0000-4000-8000-000000000092";
      const { error: ppErr } = await admin.from("partner_profiles").upsert({
        id: partnerId,
        owner_user_id: userId,
        business_name: "SwarnaBhumi Verified Bhumi Desk",
        partner_type: "builder",
        vertical: "bhumi",
        address: "Bhubaneswar-Angul Bhumi Desk, Odisha",
        phone: spec.phone,
        email: spec.email,
        approval_status: "approved",
        verification_badge: "verified_business",
      });
      if (ppErr) throw new Error(`Failed creating Bhumi Desk partner: ${ppErr.message}`);
    }

    console.log(`Provisioned Supabase ${spec.role}: ${spec.email}`);
  }
}

async function provisionLocalPg(specs: AdminSpec[]) {
  const pg = await getLocalPg();
  for (const spec of specs) {
    const existing = await pg.query<{ id: string }>(
      `SELECT id FROM auth.users WHERE lower(email) = $1`,
      [spec.email]
    );
    const userId = existing.rows[0]?.id ?? randomUUID();
    const hash = hashPassword(spec.password);

    if (existing.rows.length === 0) {
      await pg.query(
        `INSERT INTO auth.users (id, email, encrypted_password, raw_user_meta_data)
         VALUES ($1, $2, $3, $4::jsonb)`,
        [userId, spec.email, hash, JSON.stringify({ full_name: spec.fullName })]
      );
    } else {
      await pg.query(`UPDATE auth.users SET encrypted_password = $1 WHERE id = $2`, [
        hash,
        userId,
      ]);
    }

    await pg.query(
      `INSERT INTO public.profiles (id, email, full_name, phone, is_active)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, is_active = true`,
      [userId, spec.email, spec.fullName, spec.phone]
    );
    await pg.query(`DELETE FROM public.user_roles WHERE user_id = $1`, [userId]);
    await pg.query(
      `INSERT INTO public.user_roles (user_id, role, is_active) VALUES ($1, $2, true)`,
      [userId, spec.role]
    );

    console.log(`Provisioned local-pg ${spec.role}: ${spec.email}`);
  }
  await pg.close();
}

async function main() {
  const specs = loadSpecs();
  if (getBackendMode() === "supabase") {
    await provisionSupabase(specs);
  } else {
    await provisionLocalPg(specs);
  }
}

main().catch((err) => {
  console.error("Admin provisioning failed:", err);
  process.exit(1);
});
