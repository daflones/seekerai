import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/notifications";
import { sendPushToUsers } from "@/lib/push";

// Follow-ups automáticos (roda a cada 5min via pg_cron).
// Regra "winback_15min": cadastrou há 15+ min e ainda não tem
// assinatura → push + notificação no sino com a mensagem configurada
// no admin (/admin/followup, segmento "winback_15min").
export async function GET(request: NextRequest) {
  const admin = createSupabaseAdminClient();
  const key = request.headers.get("x-internal-key");
  if (key !== process.env.INTERNAL_CRON_SECRET) {
    const { data } = await admin.from("internal_kv")
      .select("value").eq("key", "cron_auth").maybeSingle();
    if (!data || key !== data.value) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }
  }

  const { data: tpl } = await admin.from("notification_templates")
    .select("id,titulo,corpo,imagem_url,link_url")
    .eq("segmento", "winback_15min").eq("ativo", true)
    .order("id").limit(1).maybeSingle();
  if (!tpl) return NextResponse.json({ sent: 0, motivo: "sem template ativo" });

  // Janela: cadastro entre 3h e 15min atrás — sem backfill de base antiga.
  const ate = new Date(Date.now() - 15 * 60_000).toISOString();
  const desde = new Date(Date.now() - 3 * 3600_000).toISOString();
  const { data: novos } = await admin.from("profiles")
    .select("id").gte("created_at", desde).lte("created_at", ate)
    .limit(500);
  const candidatos = (novos ?? []).map((r) => String(r.id));
  if (!candidatos.length) return NextResponse.json({ sent: 0 });

  // Filtra quem já assinou e quem já recebeu esta regra.
  const [{ data: subs }, { data: jaEnviados }] = await Promise.all([
    admin.from("subscriptions").select("user_id")
      .in("user_id", candidatos).in("status", ["active", "trialing"]),
    admin.from("followup_log").select("user_id")
      .in("user_id", candidatos).eq("regra", "winback_15min"),
  ]);
  const excluidos = new Set([
    ...(subs ?? []).map((r) => String(r.user_id)),
    ...(jaEnviados ?? []).map((r) => String(r.user_id)),
  ]);
  const alvo = candidatos.filter((id) => !excluidos.has(id));
  if (!alvo.length) return NextResponse.json({ sent: 0 });

  const link = tpl.link_url?.startsWith("/") ? tpl.link_url : "/app/planos";
  await Promise.all(alvo.map(async (uid) => {
    await notifyUser(admin, uid, {
      tipo: "winback",
      titulo: tpl.titulo,
      corpo: tpl.corpo,
      link_url: link,
    });
    await admin.from("followup_log")
      .insert({ user_id: uid, regra: "winback_15min" })
      .then(() => {}, () => {});
  }));
  const push = await sendPushToUsers(admin, alvo, {
    title: tpl.titulo,
    body: tpl.corpo,
    image: tpl.imagem_url,
    url: link,
    tag: "winback-15min",
  });
  return NextResponse.json({ usuarios: alvo.length, push_sent: push.sent, push_total: push.total });
}
