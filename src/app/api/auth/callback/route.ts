import { NextRequest, NextResponse } from "next/server";
import { ensureSupabaseCustomerProfile } from "@/lib/auth/session";
import { getBackendMode } from "@/lib/db/local-pg";
import { sendWelcomeEmail } from "@/lib/services/email";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/dashboard/customer";
  const safeNext = next.startsWith("/") ? next : "/dashboard/customer";

  if (getBackendMode() !== "supabase") {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user?.email) {
      const { user, newlyActivated } = await ensureSupabaseCustomerProfile({
        userId: data.user.id,
        email: data.user.email,
        fullName:
          typeof data.user.user_metadata?.full_name === "string"
            ? data.user.user_metadata.full_name
            : undefined,
      });
      if (newlyActivated && safeNext !== "/reset-password") {
        await sendWelcomeEmail({
          to: user.email,
          fullName: user.fullName,
          userId: user.id,
        });
      }
      return NextResponse.redirect(new URL(safeNext, req.url));
    }
  }

  return NextResponse.redirect(new URL("/login?error=callback_failed", req.url));
}
