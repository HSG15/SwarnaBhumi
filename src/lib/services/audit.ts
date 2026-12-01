import { executeSql, getBackendMode } from "@/lib/db/local-pg";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function writeAuditLog(params: {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  if (getBackendMode() === "supabase") {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("audit_logs").insert({
      actor_id: params.actorId,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      details: params.details ?? {},
      ip_address: params.ipAddress ?? null,
    });
    if (error) {
      console.warn("[SwarnaBhumi AuditLog Warning]", error.message);
    }
    return;
  }

  await executeSql(
    `INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details, ip_address)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
    [
      params.actorId,
      params.action,
      params.entityType,
      params.entityId,
      JSON.stringify(params.details ?? {}),
      params.ipAddress ?? null,
    ]
  );
}

export async function createNotification(params: {
  userId: string;
  title: string;
  body: string;
  category?: string;
  linkUrl?: string | null;
}) {
  if (getBackendMode() === "supabase") {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("notifications").insert({
      user_id: params.userId,
      title: params.title,
      body: params.body,
      category: params.category ?? "system",
      link_url: params.linkUrl ?? null,
    });
    if (error) {
      console.warn("[SwarnaBhumi Notification Warning]", error.message);
    }
    return;
  }

  await executeSql(
    `INSERT INTO public.notifications (user_id, title, body, category, link_url)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      params.userId,
      params.title,
      params.body,
      params.category ?? "system",
      params.linkUrl ?? null,
    ]
  );
}
