import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { HttpError } from "@/lib/api/http";
import {
  hashPassword,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth/crypto";
import { getBackendMode, getLocalPg, queryOne, queryRows } from "@/lib/db/local-pg";
import { seedDatabase } from "@/lib/db/seed";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole, SessionUser } from "@/lib/types/domain";

let inFlightSeed: Promise<ReturnType<typeof getLocalPg> extends Promise<infer T> ? T : never> | null = null;

async function ensureLocalSeedReady() {
  if (!inFlightSeed) {
    inFlightSeed = (async () => {
      const pg = await getLocalPg();
      await seedDatabase(pg);
      return pg;
    })().finally(() => {
      inFlightSeed = null;
    });
  }
  return inFlightSeed;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const mode = getBackendMode();

  if (mode === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data: authData } = await supabase.auth.getUser();
    const user = authData.user;
    if (!user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, phone, preferred_city_id, is_active")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_active) return null;

    const { data: roleRows } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("is_active", true);

    const roles = (roleRows ?? []).map((r) => r.role as AppRole);
    return {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      phone: profile.phone,
      preferredCityId: profile.preferred_city_id,
      roles: roles.length > 0 ? roles : ["customer"],
    };
  }

  // local-pg mode
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const payload = verifySessionToken(rawToken);
  if (!payload) return null;

  await ensureLocalSeedReady();

  const profile = await queryOne<{
    id: string;
    email: string;
    full_name: string;
    phone: string | null;
    preferred_city_id: string | null;
    is_active: boolean;
  }>(
    `SELECT id, email, full_name, phone, preferred_city_id, is_active
     FROM public.profiles WHERE id = $1`,
    [payload.userId]
  );

  if (!profile || !profile.is_active) return null;

  const roleRows = await queryRows<{ role: AppRole }>(
    `SELECT role FROM public.user_roles WHERE user_id = $1 AND is_active = true`,
    [profile.id]
  );

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    phone: profile.phone,
    preferredCityId: profile.preferred_city_id,
    roles: roleRows.length > 0 ? roleRows.map((r) => r.role) : ["customer"],
  };
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new HttpError(401, "Authentication required. Please log in.");
  }
  return user;
}

export function hasAnyRole(user: SessionUser, allowedRoles: AppRole[]): boolean {
  return user.roles.some((r) => allowedRoles.includes(r));
}

export async function requireRole(allowedRoles: AppRole[]): Promise<SessionUser> {
  const user = await requireAuth();
  if (!hasAnyRole(user, allowedRoles)) {
    throw new HttpError(
      403,
      "Forbidden: Your account role does not have permission for this operation."
    );
  }
  return user;
}

export async function setLocalSessionCookie(userId: string, email: string) {
  const cookieStore = await cookies();
  const token = signSessionToken(userId, email);
  const useSecure =
    process.env.NODE_ENV === "production" &&
    (process.env.NEXT_PUBLIC_APP_URL || "").startsWith("https://");
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: useSecure,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearLocalSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function registerCustomerAccount(input: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  preferredCityId?: string | null;
}): Promise<SessionUser> {
  const normalizedEmail = input.email.toLowerCase();
  const mode = getBackendMode();

  if (mode === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: input.password,
      options: { data: { full_name: input.fullName } },
    });
    if (error || !data.user) {
      throw new HttpError(400, error?.message ?? "Unable to register account.");
    }
    const admin = createSupabaseAdminClient();
    await admin.from("profiles").upsert({
      id: data.user.id,
      email: normalizedEmail,
      full_name: input.fullName,
      phone: input.phone ?? null,
      preferred_city_id: input.preferredCityId ?? null,
    });
    await admin.from("user_roles").upsert({
      user_id: data.user.id,
      role: "customer",
      is_active: true,
    });
    return {
      id: data.user.id,
      email: normalizedEmail,
      fullName: input.fullName,
      phone: input.phone ?? null,
      preferredCityId: input.preferredCityId ?? null,
      roles: ["customer"],
    };
  }

  const pg = await ensureLocalSeedReady();
  const existing = await queryOne<{ id: string }>(
    `SELECT id FROM auth.users WHERE lower(email) = $1`,
    [normalizedEmail]
  );
  if (existing) {
    throw new HttpError(409, "An account with this email already exists.");
  }

  const userId = randomUUID();
  const passwordHash = hashPassword(input.password);

  await pg.exec("BEGIN");
  try {
    await pg.query(
      `INSERT INTO auth.users (id, email, encrypted_password, raw_user_meta_data)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [userId, normalizedEmail, passwordHash, JSON.stringify({ full_name: input.fullName })]
    );
    await pg.query(
      `INSERT INTO public.profiles (id, email, full_name, phone, preferred_city_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, normalizedEmail, input.fullName, input.phone ?? null, input.preferredCityId ?? null]
    );
    await pg.query(
      `INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'customer')`,
      [userId]
    );
    await pg.exec("COMMIT");
  } catch (err) {
    await pg.exec("ROLLBACK");
    throw err;
  }

  await setLocalSessionCookie(userId, normalizedEmail);

  return {
    id: userId,
    email: normalizedEmail,
    fullName: input.fullName,
    phone: input.phone ?? null,
    preferredCityId: input.preferredCityId ?? null,
    roles: ["customer"],
  };
}

export async function authenticateWithPassword(
  email: string,
  password: string
): Promise<SessionUser> {
  const normalizedEmail = email.toLowerCase();
  const mode = getBackendMode();

  if (mode === "supabase") {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (error || !data.user) {
      throw new HttpError(401, "Invalid email or password.");
    }
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      throw new HttpError(403, "User profile is inactive or missing.");
    }
    return sessionUser;
  }

  await ensureLocalSeedReady();
  const userRow = await queryOne<{
    id: string;
    email: string;
    encrypted_password: string;
    full_name: string;
    phone: string | null;
    preferred_city_id: string | null;
    is_active: boolean;
  }>(
    `SELECT u.id, u.email, u.encrypted_password, p.full_name, p.phone, p.preferred_city_id, p.is_active
     FROM auth.users u
     JOIN public.profiles p ON p.id = u.id
     WHERE lower(u.email) = $1`,
    [normalizedEmail]
  );

  if (!userRow || !verifyPassword(password, userRow.encrypted_password)) {
    throw new HttpError(401, "Invalid email or password.");
  }
  if (!userRow.is_active) {
    throw new HttpError(403, "This account has been deactivated.");
  }

  const roles = await queryRows<{ role: AppRole }>(
    `SELECT role FROM public.user_roles WHERE user_id = $1 AND is_active = true`,
    [userRow.id]
  );

  await setLocalSessionCookie(userRow.id, userRow.email);

  return {
    id: userRow.id,
    email: userRow.email,
    fullName: userRow.full_name,
    phone: userRow.phone,
    preferredCityId: userRow.preferred_city_id,
    roles: roles.length > 0 ? roles.map((r) => r.role) : ["customer"],
  };
}
