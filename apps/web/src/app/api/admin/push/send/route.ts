import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import * as webpush from "web-push";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Disparo de notificação push pra um segmento. web-push assina com
// VAPID (chaves em env); endpoints mortos (404/410) são apagados.

const sendSchema = z.object({
  titulo: z.string().trim().min(2).max(120),
  corpo: z.string().trim().min(2).max(500),
  imagem_url: z.string().url().max(1000).nullable().optional(),
  link_url: z.string().trim().max(300).default("/app"),
  segmento: z.enum(["todos", "inativos_7d", "inativos_15d", "inativos_30d", "sem_assinatura", "sem_sites"]).default("todos"),
});

type Sub = { id: number; user_id: string; endpoint: string; p256dh: string; auth: string };

async function segmentUserIds(segmento: string, all: Sub[]): Promise<Set<string> | null> {
  const admin = createSupabaseAdminClient();
  const present = new Set(all.map((s) => s.user_id));

  if (segmento === "todos") return null; // sem filtro

  if (segmento.startsWith("inativos_")) {
    const days = Number(segmento.match(/\d+/)?.[0] ?? 7);
    const cutoff = new Date(Date.now() - days * 86400_000).toISOString();
    const ids = new Set<string>();
    // auth.admin.listUsers é paginado — varre até acabar ou achar
    // todos os usuários com subscription de push.
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) break;
      const users = data?.users ?? [];
      for (const u of users) {
        if (!present.has(u.id)) continue;
        const last = u.last_sign_in_at ?? u.created_at;
        if (last && last < cutoff) ids.add(u.id);
      }
      if (users.length < 1000) break;
    }
    return ids;
  }

  if (segmento === "sem_assinatura") {
    const { data } = await admin.from("subscriptions")
      .select("user_id").eq("status", "active");
    const active = new Set((data ?? []).map((r) => String(r.user_id)));
    return new Set([...present].filter((id) => !active.has(id)));
  }

  if (segmento === "sem_sites") {
    const { data } = await admin.from("sites").select("owner_id");
    const owners = new Set((data ?? []).map((r) => String(r.owner_id)));
    return new Set([...present].filter((id) => !owners.has(id)));
  }

  return new Set();
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session || session.profile?.role !== "admin") {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }
  const limit = await authRateLimit("admin-plan", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de outro disparo." }, { status: 429 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Revise os campos." }, { status: 400 });
  }

  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:contato@seekerai.digital";
  if (!pub || !priv) {
    return NextResponse.json({ error: "Chaves VAPID não configuradas no servidor." }, { status: 500 });
  }
  webpush.setVapidDetails(subject, pub, priv);

  const admin = createSupabaseAdminClient();
  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth");
  if (error) return NextResponse.json({ error: "Falha ao carregar assinaturas." }, { status: 500 });

  const all = (subs ?? []) as Sub[];
  const filter = await segmentUserIds(parsed.data.segmento, all);
  const targets = filter === null ? all : all.filter((s) => filter.has(s.user_id));

  const payload = JSON.stringify({
    title: parsed.data.titulo,
    body: parsed.data.corpo,
    image: parsed.data.imagem_url || undefined,
    url: parsed.data.link_url.startsWith("/") ? parsed.data.link_url : "/app",
  });

  let sent = 0;
  const dead: number[] = [];
  await Promise.all(targets.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { TTL: 86400 },
      );
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) dead.push(s.id);
    }
  }));

  if (dead.length) {
    await admin.from("push_subscriptions").delete().in("id", dead);
  }

  return NextResponse.json({ ok: true, sent, total: targets.length, removidas: dead.length });
}
