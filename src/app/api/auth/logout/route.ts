import { handleApiError, jsonOk } from "@/lib/api/http";
import { clearLocalSessionCookie, getSessionUser } from "@/lib/auth/session";
import { getBackendMode } from "@/lib/db/local-pg";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (getBackendMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } else {
      await clearLocalSessionCookie();
    }
    return jsonOk({ loggedOut: true, userId: user?.id ?? null });
  } catch (err) {
    return handleApiError(err);
  }
}
