import "server-only";
import * as webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

// Envio Web Push compartilhado — admin (disparo manual por segmento)
// e cron de follow-ups usam o mesmo caminho. Endpoints mortos (404/410)
// são removidos da tabela.

export type PushSub = { id: number; user_id: string; endpoint: string; p256dh: string; auth: string };

export type PushPayload = {
  title: string;
  body: string;
  image?: string | null;
  url?: string;
  tag?: string;
};

export function vapidConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function configure() {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:contato@seekerai.digital",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
}

// Envia pra todos os endpoints dos usuários dados. Retorna quantos
// receberam; limpa subscriptions mortas do banco.
export async function sendPushToUsers(
  admin: SupabaseClient,
  userIds: string[],
  payload: PushPayload,
): Promise<{ sent: number; total: number }> {
  if (!userIds.length || !vapidConfigured()) return { sent: 0, total: 0 };
  configure();
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth")
    .in("user_id", userIds);
  const targets = (subs ?? []) as PushSub[];
  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    image: payload.image || undefined,
    url: payload.url?.startsWith("/") ? payload.url : "/app",
    tag: payload.tag,
  });
  let sent = 0;
  const dead: number[] = [];
  await Promise.all(targets.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        body,
        { TTL: 86400 },
      );
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) dead.push(s.id);
    }
  }));
  if (dead.length) await admin.from("push_subscriptions").delete().in("id", dead);
  return { sent, total: targets.length };
}
