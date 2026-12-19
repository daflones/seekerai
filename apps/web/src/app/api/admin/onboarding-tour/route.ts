import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Config do tour guiado + CRUD de etapas + métricas de progresso.
// Tudo autenticado como admin (profile.role).

const stepSchema = z.object({
  id: z.number().int().optional(),
  ordem: z.number().int().min(0).max(99),
  chave: z.string().trim().min(1).max(40),
  titulo: z.string().trim().min(2).max(120),
  texto: z.string().trim().min(2).max(600),
  rota: z.string().trim().max(120).nullable().optional(),
  seletor: z.string().trim().max(200).nullable().optional(),
  audio_url: z.string().trim().max(600).nullable().optional(),
  narracao_texto: z.string().trim().max(600).nullable().optional(),
  ativo: z.boolean().default(true),
});

const cfgSchema = z.object({
  enabled: z.boolean(),
  narracao: z.boolean(),
  versao: z.string().trim().min(1).max(20),
  bonus: z.number().int().min(0).max(200),
  welcomeAudio: z.string().trim().max(600).nullable().optional(),
});

async function requireAdmin() {
  const session = await verifiedSession();
  if (!session || session.profile?.role !== "admin") return null;
  return session;
}

export async function GET() {
  if (!await requireAdmin()) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  const admin = createSupabaseAdminClient();
  const [{ data: settings }, { data: steps }, { data: progress }] = await Promise.all([
    admin.from("app_settings").select("key,value")
      .in("key", ["onb_enabled", "onb_narration", "onb_version", "onb_bonus_credits", "onb_welcome_audio"]),
    admin.from("onboarding_steps").select("*").order("ordem"),
    admin.from("onboarding_progress").select("status,bonus_creditos"),
  ]);
  const map = new Map((settings ?? []).map((r) => [String(r.key), r.value]));
  const stats = { convidado: 0, iniciado: 0, concluido: 0, recusado: 0, abandonado: 0, creditos: 0 };
  for (const p of progress ?? []) {
    const s = String(p.status) as keyof typeof stats;
    if (s in stats) stats[s]++;
    stats.creditos += Number(p.bonus_creditos) || 0;
  }
  return NextResponse.json({
    config: {
      enabled: map.get("onb_enabled") !== false,
      narracao: map.get("onb_narration") !== false,
      versao: String(map.get("onb_version") ?? "v1").replaceAll('"', ""),
      bonus: Number(map.get("onb_bonus_credits") ?? 25),
      welcomeAudio: typeof map.get("onb_welcome_audio") === "string" ? String(map.get("onb_welcome_audio")) : "",
    },
    steps: steps ?? [],
    stats,
  });
}

export async function PATCH(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  const limit = await authRateLimit("admin-plan", session.user.id, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde antes de salvar de novo." }, { status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  const { tipo } = (body ?? {}) as { tipo?: string };
  const admin = createSupabaseAdminClient();

  if (tipo === "config") {
    const parsed = cfgSchema.safeParse((body as { config?: unknown }).config);
    if (!parsed.success) return NextResponse.json({ error: "Config inválida." }, { status: 400 });
    const c = parsed.data;
    await admin.from("app_settings").upsert([
      { key: "onb_enabled", value: c.enabled },
      { key: "onb_narration", value: c.narracao },
      { key: "onb_version", value: JSON.stringify(c.versao) },
      { key: "onb_bonus_credits", value: c.bonus },
      { key: "onb_welcome_audio", value: JSON.stringify(c.welcomeAudio ?? "") },
    ], { onConflict: "key" });
    return NextResponse.json({ ok: true });
  }

  if (tipo === "step") {
    const parsed = stepSchema.safeParse((body as { step?: unknown }).step);
    if (!parsed.success) return NextResponse.json({ error: "Etapa inválida." }, { status: 400 });
    const s = parsed.data;
    const row = {
      ordem: s.ordem, chave: s.chave, titulo: s.titulo, texto: s.texto,
      rota: s.rota || null, seletor: s.seletor || null,
      audio_url: s.audio_url || null, narracao_texto: s.narracao_texto || null,
      ativo: s.ativo, updated_at: new Date().toISOString(),
    };
    const { error } = s.id
      ? await admin.from("onboarding_steps").update(row).eq("id", s.id)
      : await admin.from("onboarding_steps").insert(row);
    if (error) return NextResponse.json({ error: "Falha ao salvar." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (tipo === "delete") {
    const id = (body as { id?: unknown }).id;
    if (typeof id !== "number") return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    await admin.from("onboarding_steps").delete().eq("id", id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Tipo desconhecido." }, { status: 400 });
}
