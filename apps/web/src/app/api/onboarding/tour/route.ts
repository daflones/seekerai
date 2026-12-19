import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Tour guiado do onboarding. GET entrega config + etapas + progresso;
// POST grava a decisão — e só o servidor concede o bônus de créditos
// (apply_credit_delta com ref único por usuário×versão = idempotente).

const SETTING_KEYS = ["onb_enabled", "onb_narration", "onb_version", "onb_bonus_credits", "onb_welcome_audio", "first_purchase_discount_pct"] as const;

const actionSchema = z.object({
  acao: z.enum(["iniciar", "concluir", "recusar", "abandonar", "etapa"]),
  etapa: z.number().int().min(0).max(50).optional(),
});

async function readConfig() {
  const admin = createSupabaseAdminClient();
  const [{ data }, { data: rule }] = await Promise.all([
    admin.from("app_settings").select("key,value").in("key", [...SETTING_KEYS]),
    admin.from("credit_action_rules").select("cost,enabled").eq("action", "search").maybeSingle(),
  ]);
  const map = new Map((data ?? []).map((r) => [String(r.key), r.value]));
  const num = (k: string, def: number) => {
    const v = map.get(k);
    const n = typeof v === "number" ? v : Number(v ?? NaN);
    return Number.isFinite(n) ? n : def;
  };
  return {
    enabled: map.get("onb_enabled") !== false,
    narracao: map.get("onb_narration") !== false,
    versao: String(map.get("onb_version") ?? "v1").replaceAll('"', ""),
    // Crédito de boas-vindas = exatamente o custo de UMA busca (regra
    // "search" do admin), pra primeira busca do tour rodar. Não é citado
    // na tela. Sem regra legível, cai no valor salvo em onb_bonus_credits.
    bonus: Math.min(200, Math.max(0, rule?.enabled && Number.isFinite(Number(rule.cost))
      ? Number(rule.cost) : num("onb_bonus_credits", 0))),
    welcomeAudio: typeof map.get("onb_welcome_audio") === "string" ? String(map.get("onb_welcome_audio")) : null,
    couponPct: Math.min(90, Math.max(0, num("first_purchase_discount_pct", 0))),
  };
}

export async function GET() {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const cfg = await readConfig();
  if (!cfg.enabled) return NextResponse.json({ enabled: false });

  const [{ data: steps }, { data: progress }] = await Promise.all([
    session.supabase.from("onboarding_steps")
      .select("id,ordem,chave,titulo,texto,rota,seletor,audio_url,narracao_texto")
      .eq("ativo", true).order("ordem"),
    session.supabase.from("onboarding_progress")
      .select("status,etapa,bonus_creditos")
      .eq("versao", cfg.versao).maybeSingle(),
  ]);
  const nome = session.profile?.nome?.trim().split(/\s+/)[0] ?? "";
  return NextResponse.json({
    enabled: true, versao: cfg.versao, narracao: cfg.narracao,
    bonus: cfg.bonus, couponPct: cfg.couponPct, welcomeAudio: cfg.welcomeAudio,
    nome, steps: steps ?? [],
    progress: progress ?? null,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const uid = session.user.id;
  const limit = await authRateLimit("app-action", uid, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });

  let body: unknown;
  try { body = await request.json(); } catch { body = {}; }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Ação inválida." }, { status: 400 });

  const cfg = await readConfig();
  const versao = cfg.versao;
  const db = session.supabase;
  const { data: atual } = await db.from("onboarding_progress")
    .select("status,bonus_creditos").eq("versao", versao).eq("user_id", uid).maybeSingle();
  const admin = createSupabaseAdminClient();

  async function setStatus(status: string, etapa = 0, bonus = 0) {
    await db.from("onboarding_progress").upsert(
      { user_id: uid, versao, status, etapa, bonus_creditos: bonus, atualizado_em: new Date().toISOString() },
      { onConflict: "user_id,versao" },
    );
  }

  switch (parsed.data.acao) {
    case "recusar":
      if (!atual) await setStatus("recusado");
      return NextResponse.json({ ok: true });
    case "abandonar":
      if (atual?.status === "iniciado") await setStatus("abandonado", parsed.data.etapa ?? 0);
      return NextResponse.json({ ok: true });
    case "etapa":
      if (atual?.status === "iniciado") await setStatus("iniciado", parsed.data.etapa ?? 0);
      return NextResponse.json({ ok: true });
    case "concluir":
      if (atual?.status === "iniciado") {
        await session.supabase.from("onboarding_progress")
          .update({ status: "concluido", etapa: parsed.data.etapa ?? 0, atualizado_em: new Date().toISOString() })
          .eq("user_id", uid).eq("versao", versao).eq("status", "iniciado");
      }
      return NextResponse.json({ ok: true });
    case "iniciar": {
      if (atual && atual.status !== "abandonado") {
        return NextResponse.json({ ok: true, creditos: 0, ja: true });
      }
      await setStatus("iniciado", 0, cfg.bonus);
      // Bônus no início: cobre exatamente uma busca (brandkit/site só apresentados).
      // Ref único por usuário×versão — replay/reload nunca duplica.
      let creditos = 0;
      if (cfg.bonus > 0) {
        const ref = `onb-bonus:${uid}:${versao}`;
        const { error } = await admin.rpc("apply_credit_delta", {
          p_user: uid,
          p_delta: cfg.bonus,
          p_motivo: `Bônus de boas-vindas do tour (${versao})`,
          p_ref: ref,
        });
        if (!error) creditos = cfg.bonus;
        else if (error.code === "P0002" || error.code === "22023") creditos = 0;
      }
      return NextResponse.json({ ok: true, creditos });
    }
  }
}
