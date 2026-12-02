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

    let { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, phone, preferred_city_id, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile) {
      await ensureSupabaseCustomerProfile({
        userId: user.id,
        email: (user.email || "").toLowerCase(),
        fullName:
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name
            : undefined,
        phone:
          typeof user.user_metadata?.phone === "string"
            ? user.user_metadata.phone
            : undefined,
        preferredCityId:
          typeof user.user_metadata?.preferred_city_id === "string"
            ? user.user_metadata.preferred_city_id
            : null,
      });
      const retry = await supabase
        .from("profiles")
        .select("id, email, full_name, phone, preferred_city_id, is_active")
        .eq("id", user.id)
        .maybeSingle();
      profile = retry.data;
    }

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

export function isVerticalAdmin(
  user: SessionUser,
  vertical: "swarna" | "bhumi"
): boolean {
  if (user.roles.includes("admin")) return true;
  if (vertical === "swarna") return user.roles.includes("swarna_admin");
  return user.roles.includes("bhumi_admin");
}

export function isAnyAdmin(user: SessionUser): boolean {
  return (
    user.roles.includes("admin") ||
    user.roles.includes("swarna_admin") ||
    user.roles.includes("bhumi_admin")
  );
}

export async function requireVerticalAdmin(
  vertical: "swarna" | "bhumi"
): Promise<SessionUser> {
  const user = await requireAuth();
  if (!isVerticalAdmin(user, vertical)) {
    throw new HttpError(
      403,
      vertical === "swarna"
        ? "Forbidden: Only Swarna-Admin may manage Swarna gold & jewellery operations."
        : "Forbidden: Only Bhumi-Admin may manage Bhumi land & property operations."
    );
  }
  return user;
}

const OTP_COOLDOWN_MS = 60_000;
const otpCooldownMap = new Map<string, number>();

export function resetOtpCooldownForTests() {
  otpCooldownMap.clear();
}

export function enforceOtpCooldown(key: string): number {
  const now = Date.now();
  const lastSentAt = otpCooldownMap.get(key) ?? 0;
  const elapsed = now - lastSentAt;
  if (lastSentAt > 0 && elapsed < OTP_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
    throw new HttpError(
      429,
      `Please wait ${retryAfterSeconds}s before requesting another verification email.`,
      { retryAfterSeconds }
    );
  }
  otpCooldownMap.set(key, now);
  return Math.ceil(OTP_COOLDOWN_MS / 1000);
}

export async function ensureSupabaseCustomerProfile(input: {
  userId: string;
  email: string;
  fullName?: string;
  phone?: string;
  preferredCityId?: string | null;
}): Promise<{ user: SessionUser; newlyActivated: boolean }> {
  const normalizedEmail = input.email.toLowerCase();
  const admin = createSupabaseAdminClient();

  const { data: existingProfile, error: selProfErr } = await admin
    .from("profiles")
    .select("id, email, full_name, phone, preferred_city_id, is_active")
    .eq("id", input.userId)
    .maybeSingle();
  if (selProfErr) {
    throw new HttpError(500, `Failed reading customer profile: ${selProfErr.message}`);
  }

  const resolvedName =
    input.fullName?.trim() ||
    existingProfile?.full_name ||
    normalizedEmail.split("@")[0] ||
    "Customer";

  let newlyActivated = false;
  if (!existingProfile) {
    newlyActivated = true;
    const { error: upsertErr } = await admin.from("profiles").upsert({
      id: input.userId,
      email: normalizedEmail,
      full_name: resolvedName,
      phone: input.phone ?? null,
      preferred_city_id: input.preferredCityId ?? null,
      is_active: true,
    });
    if (upsertErr) {
      throw new HttpError(500, `Failed saving customer profile: ${upsertErr.message}`);
    }
  } else if (input.fullName || input.phone || input.preferredCityId !== undefined) {
    const { error: updErr } = await admin
      .from("profiles")
      .update({
        full_name: input.fullName?.trim() || existingProfile.full_name,
        phone: input.phone ?? existingProfile.phone,
        preferred_city_id:
          input.preferredCityId !== undefined
            ? input.preferredCityId
            : existingProfile.preferred_city_id,
      })
      .eq("id", input.userId);
    if (updErr) {
      throw new HttpError(500, `Failed updating customer profile: ${updErr.message}`);
    }
  }

  const { data: existingRoles, error: rolesErr } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", input.userId)
    .eq("is_active", true);
  if (rolesErr) {
    throw new HttpError(500, `Failed reading user roles: ${rolesErr.message}`);
  }

  let roles = (existingRoles ?? []).map((r) => r.role as AppRole);
  if (roles.length === 0) {
    // Public registration & OTP verification NEVER grant non-customer roles
    const { error: roleUpsertErr } = await admin.from("user_roles").upsert(
      { user_id: input.userId, role: "customer", is_active: true },
      { onConflict: "user_id,role" }
    );
    if (roleUpsertErr) {
      throw new HttpError(500, `Failed assigning customer role: ${roleUpsertErr.message}`);
    }
    roles = ["customer"];
    newlyActivated = true;
  }

  return {
    newlyActivated,
    user: {
      id: input.userId,
      email: normalizedEmail,
      fullName: resolvedName,
      phone: input.phone ?? existingProfile?.phone ?? null,
      preferredCityId:
        input.preferredCityId !== undefined
          ? input.preferredCityId
          : existingProfile?.preferred_city_id ?? null,
      roles,
    },
  };
}

export async function registerCustomerAccount(input: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  preferredCityId?: string | null;
}): Promise<{
  user: SessionUser | null;
  requiresOtpVerification: boolean;
  email: string;
  cooldownSeconds: number;
  newlyActivated: boolean;
}> {
  const normalizedEmail = input.email.toLowerCase();
  const mode = getBackendMode();

  if (mode === "supabase") {
    const cooldownSeconds = enforceOtpCooldown(`signup:${normalizedEmail}`);
    const supabase = await createSupabaseServerClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: input.password,
      options: {
        emailRedirectTo: `${appUrl}/api/auth/callback?next=/dashboard/customer`,
        data: {
          full_name: input.fullName,
          phone: input.phone ?? null,
          preferred_city_id: input.preferredCityId ?? null,
        },
      },
    });
    if (error) {
      throw new HttpError(400, error.message || "Unable to register account.");
    }
    if (!data.user) {
      throw new HttpError(400, "Unable to initiate customer signup.");
    }
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new HttpError(
        409,
        "An account with this email is already registered. Please sign in or use Email OTP Login."
      );
    }

    if (!data.session) {
      // Supabase native 6-digit email OTP verification required
      return {
        user: null,
        requiresOtpVerification: true,
        email: normalizedEmail,
        cooldownSeconds,
        newlyActivated: false,
      };
    }

    const { user, newlyActivated } = await ensureSupabaseCustomerProfile({
      userId: data.user.id,
      email: normalizedEmail,
      fullName: input.fullName,
      phone: input.phone,
      preferredCityId: input.preferredCityId ?? null,
    });
    return {
      user,
      requiresOtpVerification: false,
      email: normalizedEmail,
      cooldownSeconds,
      newlyActivated,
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
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
         preferred_city_id = COALESCE(EXCLUDED.preferred_city_id, public.profiles.preferred_city_id)`,
      [userId, normalizedEmail, input.fullName, input.phone ?? null, input.preferredCityId ?? null]
    );
    await pg.query(
      `INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'customer') ON CONFLICT (user_id, role) DO NOTHING`,
      [userId]
    );
    await pg.exec("COMMIT");
  } catch (err) {
    await pg.exec("ROLLBACK");
    throw err;
  }

  await setLocalSessionCookie(userId, normalizedEmail);

  return {
    user: {
      id: userId,
      email: normalizedEmail,
      fullName: input.fullName,
      phone: input.phone ?? null,
      preferredCityId: input.preferredCityId ?? null,
      roles: ["customer"],
    },
    requiresOtpVerification: false,
    email: normalizedEmail,
    cooldownSeconds: 60,
    newlyActivated: true,
  };
}

export async function sendSupabaseEmailOtp(input: {
  email: string;
  mode: "login" | "signup";
  fullName?: string;
  phone?: string;
  preferredCityId?: string | null;
  password?: string;
}): Promise<{ email: string; otpType: "signup" | "email"; cooldownSeconds: number }> {
  if (getBackendMode() !== "supabase") {
    throw new HttpError(
      503,
      "Live 6-digit email OTP verification requires Supabase Auth configuration (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY) with Brevo SMTP."
    );
  }

  const normalizedEmail = input.email.toLowerCase();
  const cooldownSeconds = enforceOtpCooldown(`${input.mode}:${normalizedEmail}`);
  const supabase = await createSupabaseServerClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  if (input.mode === "signup" && input.password) {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: input.password,
      options: {
        emailRedirectTo: `${appUrl}/api/auth/callback?next=/dashboard/customer`,
        data: {
          full_name: input.fullName || normalizedEmail.split("@")[0],
          phone: input.phone ?? null,
          preferred_city_id: input.preferredCityId ?? null,
        },
      },
    });
    if (error) {
      throw new HttpError(400, error.message);
    }
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new HttpError(409, "Account already exists. Use Email OTP Sign In instead.");
    }
    return { email: normalizedEmail, otpType: "signup", cooldownSeconds };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      shouldCreateUser: input.mode === "signup",
      emailRedirectTo: `${appUrl}/api/auth/callback?next=/dashboard/customer`,
      data:
        input.mode === "signup"
          ? {
            full_name: input.fullName || normalizedEmail.split("@")[0],
            phone: input.phone ?? null,
            preferred_city_id: input.preferredCityId ?? null,
          }
          : undefined,
    },
  });

  if (error) {
    throw new HttpError(400, error.message || "Failed to dispatch Supabase OTP email.");
  }

  return { email: normalizedEmail, otpType: "email", cooldownSeconds };
}

export async function verifySupabaseEmailOtp(input: {
  email: string;
  token: string;
  type: "email" | "signup" | "recovery";
  fullName?: string;
  phone?: string;
  preferredCityId?: string | null;
}): Promise<{ user: SessionUser; newlyActivated: boolean }> {
  if (getBackendMode() !== "supabase") {
    throw new HttpError(
      503,
      "Live email OTP verification requires Supabase Auth configuration."
    );
  }

  const normalizedEmail = input.email.toLowerCase();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: normalizedEmail,
    token: input.token,
    type: input.type,
  });

  if (error || !data.user) {
    throw new HttpError(
      401,
      error?.message || "Invalid or expired 6-digit verification code."
    );
  }

  const { user, newlyActivated } = await ensureSupabaseCustomerProfile({
    userId: data.user.id,
    email: normalizedEmail,
    fullName:
      input.fullName ??
      (typeof data.user.user_metadata?.full_name === "string"
        ? data.user.user_metadata.full_name
        : undefined),
    phone:
      input.phone ??
      (typeof data.user.user_metadata?.phone === "string"
        ? data.user.user_metadata.phone
        : undefined),
    preferredCityId:
      input.preferredCityId !== undefined
        ? input.preferredCityId
        : typeof data.user.user_metadata?.preferred_city_id === "string"
          ? data.user.user_metadata.preferred_city_id
          : null,
  });

  return { user, newlyActivated };
}

export async function resendSupabaseEmailOtp(input: {
  email: string;
  type: "signup" | "email";
}): Promise<{ email: string; cooldownSeconds: number }> {
  if (getBackendMode() !== "supabase") {
    throw new HttpError(503, "Live OTP resend requires Supabase Auth configuration.");
  }

  const normalizedEmail = input.email.toLowerCase();
  const cooldownSeconds = enforceOtpCooldown(`resend:${input.type}:${normalizedEmail}`);
  const supabase = await createSupabaseServerClient();

  if (input.type === "signup") {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: normalizedEmail,
    });
    if (error) {
      throw new HttpError(400, error.message || "Failed to resend confirmation OTP.");
    }
    return { email: normalizedEmail, cooldownSeconds };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: { shouldCreateUser: false },
  });
  if (error) {
    throw new HttpError(400, error.message || "Failed to resend sign-in OTP.");
  }
  return { email: normalizedEmail, cooldownSeconds };
}

export async function requestSupabasePasswordReset(
  email: string
): Promise<{ sent: boolean; cooldownSeconds: number }> {
  if (getBackendMode() !== "supabase") {
    throw new HttpError(
      503,
      "Self-service email password reset requires Supabase Auth + Brevo SMTP configuration."
    );
  }
  const normalizedEmail = email.toLowerCase();
  const cooldownSeconds = enforceOtpCooldown(`recovery:${normalizedEmail}`);
  const supabase = await createSupabaseServerClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo: `${appUrl}/api/auth/callback?next=/reset-password`,
  });
  if (error) {
    console.warn("[SwarnaBhumi PasswordReset Warning]", error.message);
  }
  return { sent: true, cooldownSeconds };
}

export async function completeSupabasePasswordReset(input: {
  password: string;
  email?: string;
  token?: string;
}): Promise<{ updated: boolean }> {
  if (getBackendMode() !== "supabase") {
    throw new HttpError(503, "Password reset requires Supabase Auth configuration.");
  }
  const supabase = await createSupabaseServerClient();
  if (input.email && input.token) {
    const { error: otpErr } = await supabase.auth.verifyOtp({
      email: input.email.toLowerCase(),
      token: input.token,
      type: "recovery",
    });
    if (otpErr) {
      throw new HttpError(401, otpErr.message || "Invalid or expired recovery code.");
    }
  }

  const { data: userCheck } = await supabase.auth.getUser();
  if (!userCheck.user) {
    throw new HttpError(
      401,
      "Recovery session expired or invalid. Please request a fresh password reset email."
    );
  }

  const { error } = await supabase.auth.updateUser({ password: input.password });
  if (error) {
    throw new HttpError(400, error.message || "Unable to update password.");
  }
  return { updated: true };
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
