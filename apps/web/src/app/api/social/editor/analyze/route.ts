import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits } from "@/lib/social/jobs";
import { analyzeArtwork, cachedAnalysis, ANALYZER_V } from "@/lib/social/editor/analyzer";
import { loadBrandCtx } from "@/lib/social/editor/context";
import type { CachedAnalysis } from "@/lib/social/editor/schema";
import { fetchImageBytes } from "@/lib/social/editor/storage";
import { sniffImageMime } from "@/lib/social/layers";

// "Identificar elementos" — uma chamada multimodal devolve a árvore
// de elementos (bbox %, papel, editabilidade) da arte atual. O
// resultado fica cacheado em meta.analise por URL de arte — rerodar
// na mesma arte é grátis. Cobra 1 crédito social_text (mesma ação
// dos assistentes rápidos) apenas na análise nova.

const schema = z.object({
  postId: z.string().uuid(),
  slideIdx: z.number().int().min(0).max(9).default(0),
  force: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }

  const admin = createSupabaseAdminClient();
  const { data: post } = await admin.from("social_posts").select("*")
    .eq("id", parsed.data.postId).eq("user_id", session.user.id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });

  const meta = (post.meta ?? {}) as Record<string, unknown>;
  const artUrl = Array.isArray(post.images) ? post.images[parsed.data.slideIdx] ?? post.images[0] : null;
  if (!artUrl) return NextResponse.json({ error: "Arte ausente." }, { status: 409 });

  // Cache por URL — a arte mudou (edição/manual) invalida sozinho.
  const cached = parsed.data.force ? null : cachedAnalysis(meta, artUrl);
  if (cached) {
    return NextResponse.json({ analise: cached, cached: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const requestRef = crypto.randomUUID();
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action: "social_text",
      businessRef: String(post.workspace_id), requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }

  try {
    // Bytes → data URL: provedores de visão nem sempre alcançam a URL
    // pública do storage (mesmo padrão do visionExtract do layerize).
    const buf = await fetchImageBytes(artUrl);
    if (!buf) {
      await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: requestRef });
      return NextResponse.json({ error: "Não consegui baixar a arte." }, { status: 409 });
    }
    const mime = sniffImageMime(buf) ?? "image/png";
    const artInput = `data:${mime};base64,${buf.toString("base64")}`;
    const diag: string[] = [];
    const ctx = await loadBrandCtx(admin, post, meta).catch(() => undefined);
    const r = await analyzeArtwork(artInput, String(post.formato ?? "feed"), ctx, diag);
    if (!r) {
      await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: requestRef });
      // diag expõe qual elos da cadeia falharam (sem chave, sem JSON,
      // schema) — diagnóstico visível na resposta de erro.
      return NextResponse.json({
        error: `A análise falhou${diag.length ? ` — ${diag.slice(0, 4).join("; ")}` : " — tente novamente."}`,
        diag,
      }, { status: 503 });
    }
    const analise: CachedAnalysis = {
      ...r.analysis, art_url: artUrl, modelo: r.modelo, ts: Date.now(),
      an_v: ANALYZER_V,
      // Diagnóstico admin: quantos elementos o modelo emitiu vs.
      // quantos validaram, por tipo + resposta bruta truncada (§10).
      diag: {
        recebidos: r.stats.recebidos, validados: r.stats.validados,
        descartados: r.stats.descartados,
        textos: r.analysis.elementos.filter((e) => e.tipo === "texto").length,
        graficos: r.analysis.elementos.filter((e) => e.tipo === "forma" || e.tipo === "efeito").length,
        fotos: r.analysis.elementos.filter((e) => e.tipo === "imagem" || e.tipo === "pessoa" || e.tipo === "produto").length,
        modelo: r.modelo, an_v: ANALYZER_V,
      },
      raw: r.raw,
    };
    const { data: updated } = await admin.from("social_posts")
      .update({ meta: { ...meta, analise } }).eq("id", post.id).select("id").single();
    void updated;
    return NextResponse.json({ analise, cached: false }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: requestRef })
      .then(() => undefined, () => undefined);
    return NextResponse.json({ error: "A análise falhou — tente novamente." }, { status: 500 });
  }
}
