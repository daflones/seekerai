import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits, startJob } from "@/lib/social/jobs";
import { regenPlanItem, regenPlanItemCaption, runPlanJob } from "@/lib/social/pipeline";

// Planejamento semanal/mensal: POST dispara a geração (job), PATCH
// reorganiza/edita itens do calendário.

const postSchema = z.object({
  workspaceId: z.string().uuid(),
  semanas: z.number().int().min(1).max(6).default(1),
  postsPorSemana: z.number().int().min(1).max(10).default(4),
  inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  briefing: z.string().max(1500).optional(),
  campanhas: z.string().max(1500).optional(),
  // Item manual no calendário (sem IA/créditos).
  item: z.object({
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    tema: z.string().trim().min(2).max(300),
    formato: z.enum(["feed", "portrait", "story", "carousel", "reels_cover"]).default("feed"),
    objetivo: z.string().max(120).optional(),
    pilar: z.string().max(120).optional(),
  }).optional(),
});

const patchSchema = z.object({
  itemId: z.string().uuid().optional(),
  planId: z.string().uuid().optional(),
  // Replaneja via IA: "item" = novo tema/copy; "caption" = nova legenda.
  regen: z.enum(["item", "caption"]).optional(),
  status: z.enum(["ideia", "planejado", "producao", "arte_gerada", "revisao",
    "aprovado", "exportado", "publicado"]).optional(),
  planStatus: z.enum(["ativo", "arquivado"]).optional(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tema: z.string().max(300).optional(),
  ordem: z.number().int().min(0).optional(),
});

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const ws = request.nextUrl.searchParams.get("workspaceId");
  if (!ws) return NextResponse.json({ error: "workspaceId ausente." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const [plans, items] = await Promise.all([
    admin.from("social_plans").select("id,periodo_inicio,semanas,posts_por_semana,status,created_at")
      .eq("workspace_id", ws).eq("user_id", session.user.id)
      .order("created_at", { ascending: false }).limit(8),
    admin.from("social_plan_items").select("*,social_posts(images)")
      .eq("workspace_id", ws).eq("user_id", session.user.id)
      .order("data", { ascending: true }).order("ordem", { ascending: true }).limit(200),
  ]);
  return NextResponse.json({ plans: plans.data ?? [], items: items.data ?? [] },
    { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { workspaceId } = parsed.data;
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("social_workspaces").select("id")
    .eq("id", workspaceId).eq("user_id", session.user.id).maybeSingle();
  if (!ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });

  if (parsed.data.item) {
    const { error } = await admin.from("social_plan_items").insert({
      workspace_id: workspaceId, user_id: session.user.id,
      data: parsed.data.item.data, tema: parsed.data.item.tema,
      formato: parsed.data.item.formato, objetivo: parsed.data.item.objetivo ?? null,
      pilar: parsed.data.item.pilar ?? null, status: "ideia", ordem: 99,
    });
    if (error) return NextResponse.json({ error: "Não foi possível adicionar." }, { status: 500 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const requestRef = crypto.randomUUID();
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action: "social_plan",
      businessRef: workspaceId, requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
  const started = await startJob({
    userId: session.user.id, workspaceId, tipo: "plan",
    input: {
      semanas: parsed.data.semanas, postsPorSemana: parsed.data.postsPorSemana,
      inicio: parsed.data.inicio,
      config: { briefing: parsed.data.briefing, campanhas: parsed.data.campanhas },
    },
    requestRef, run: runPlanJob,
  });
  if ("error" in started) {
    await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: requestRef });
    return NextResponse.json({ error: started.error }, { status: started.status });
  }
  return NextResponse.json({ jobId: started.jobId }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.itemId && !parsed.data.planId)) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  if (parsed.data.regen && parsed.data.itemId) {
    const limit = await authRateLimit("app-action", session.user.id, request.headers);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
    }
    const r = parsed.data.regen === "caption"
      ? await regenPlanItemCaption(parsed.data.itemId, session.user.id)
      : await regenPlanItem(parsed.data.itemId, session.user.id);
    return NextResponse.json(r, { status: r.ok ? 200 : 422, headers: { "Cache-Control": "no-store" } });
  }
  const admin = createSupabaseAdminClient();
  if (parsed.data.planId) {
    await admin.from("social_plans").update({ status: parsed.data.planStatus ?? "ativo" })
      .eq("id", parsed.data.planId).eq("user_id", session.user.id);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  const patch: Record<string, unknown> = {};
  if (parsed.data.status) patch.status = parsed.data.status;
  if (parsed.data.data) patch.data = parsed.data.data;
  if (parsed.data.tema !== undefined) patch.tema = parsed.data.tema;
  if (parsed.data.ordem !== undefined) patch.ordem = parsed.data.ordem;
  const { error } = await admin.from("social_plan_items").update(patch)
    .eq("id", parsed.data.itemId).eq("user_id", session.user.id);
  if (error) return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
