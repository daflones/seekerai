import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits, startJob } from "@/lib/social/jobs";
import { photoToDataUrl, runPostsJob } from "@/lib/social/pipeline";
import { canvasSize, sanitizeSpec } from "@/lib/social/layers";
import { slideElement } from "@/lib/social/render";
import { loadArtFonts } from "@/lib/social/fonts";
import { ImageResponse } from "next/og";

// Posts do Social Studio: POST dispara a geração (amostras, avulsa ou
// item do planejamento); PUT re-renderiza um spec editado no editor.

const BUCKET = "site-assets";

const postSchema = z.object({
  workspaceId: z.string().uuid(),
  formato: z.enum(["feed", "portrait", "story", "carousel", "reels_cover"]).default("feed"),
  tipoPost: z.string().max(120).optional(),
  count: z.number().int().min(1).max(4).default(1),
  slides: z.number().int().min(2).max(6).optional(),
  prompt: z.string().max(2000).optional(),
  // Motor de geração: modelos de imagem (padrão) ou templates em camadas.
  modo: z.enum(["essencial", "premium", "avancado", "layers"]).optional(),
  // Controles de criação (override por post sobre o Brand Kit).
  incluir_textos: z.boolean().optional(),
  usar_logo: z.enum(["kit", "sim", "nao"]).optional(),
  ig_refs: z.boolean().optional(),
  humanizacao: z.enum(["auto", "priorizar", "nunca"]).optional(),
  planItemId: z.string().uuid().optional(),
  refinePostId: z.string().uuid().optional(),
  variacaoDe: z.string().uuid().optional(),
  // Modalidade da edição com IA (§3): pontual (cirúrgica) | refino
  // (polimento). Variação usa variacaoDe. Default: pontual.
  edicao_tipo: z.enum(["pontual", "refino"]).optional(),
  // Referências visuais por geração — até 10 (o pipeline limita ao
  // máximo do modelo via SOCIAL_MAX_REFS).
  refs: z.array(z.object({
    url: z.string().max(2000),
    finalidade: z.enum(["decidir", "produto", "estabelecimento", "pessoa",
      "logo", "estetica", "composicao", "iluminacao", "identidade", "obrigatoria"]).default("decidir"),
    instrucao: z.string().max(300).optional(),
    permiteIA: z.boolean().default(false),
    obrigatoria: z.boolean().default(false),
  })).max(10).optional(),
});

const putSchema = z.object({
  id: z.string().uuid(),
  spec: z.unknown(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["rascunho", "gerado", "revisao", "aprovado", "exportado", "publicado"]).optional(),
  caption: z.string().max(4000).optional(),
  data_planejada: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  // Avaliação humana da arte (calibra revisão automática) — vai em meta.avaliacao.
  avaliacao: z.enum(["aprovado", "rejeitado", "excelente"]).optional(),
  avaliacao_motivos: z.array(z.string().max(80)).max(10).optional(),
  // Comentário livre do cliente ("Não gostei — o que melhorar?") —
  // alimenta a memória criativa junto com os motivos selecionados.
  avaliacao_comentario: z.string().max(400).optional(),
  // Restaurar versão do histórico (§11): índice em meta.versoes.
  versao_idx: z.number().int().min(0).optional(),
});

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const { data } = await admin.from("social_posts").select("*")
      .eq("id", id).eq("user_id", session.user.id).maybeSingle();
    if (!data) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
    return NextResponse.json({ post: data }, { headers: { "Cache-Control": "no-store" } });
  }
  const ws = request.nextUrl.searchParams.get("workspaceId");
  if (!ws) return NextResponse.json({ error: "workspaceId ausente." }, { status: 400 });
  const { data } = await admin.from("social_posts").select("*")
    .eq("workspace_id", ws).eq("user_id", session.user.id)
    .order("created_at", { ascending: false }).limit(60);
  return NextResponse.json({ posts: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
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
  if (parsed.data.planItemId) {
    const { data: item } = await admin.from("social_plan_items").select("id")
      .eq("id", parsed.data.planItemId).eq("user_id", session.user.id).maybeSingle();
    if (!item) return NextResponse.json({ error: "Item do planejamento não encontrado." }, { status: 404 });
  }
  const srcId = parsed.data.refinePostId ?? parsed.data.variacaoDe;
  if (srcId) {
    const { data: src } = await admin.from("social_posts").select("id")
      .eq("id", srcId).eq("user_id", session.user.id).maybeSingle();
    if (!src) return NextResponse.json({ error: "Post de referência não encontrado." }, { status: 404 });
  }

  // Custo por post gerado (amostras = 2 posts → 2x a ação). Refine/variação = 1.
  const count = srcId ? 1 : parsed.data.count;
  const requestRef = crypto.randomUUID();
  try {
    for (let i = 0; i < count; i++) {
      await reserveCredits(admin, {
        userId: session.user.id, action: "social_post",
        businessRef: workspaceId, requestRef: `${requestRef}:${i}`,
      });
    }
  } catch (e) {
    if (e instanceof BillingError) {
      for (let i = 0; i < count; i++) {
        await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: `${requestRef}:${i}` });
      }
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    throw e;
  }
  const started = await startJob({
    userId: session.user.id, workspaceId, tipo: "posts",
    input: {
      formato: parsed.data.formato, tipoPost: parsed.data.tipoPost,
      count, slides: parsed.data.slides,
      prompt: parsed.data.prompt, modo: parsed.data.modo,
      incluir_textos: parsed.data.incluir_textos,
      usar_logo: parsed.data.usar_logo, ig_refs: parsed.data.ig_refs,
      humanizacao: parsed.data.humanizacao,
      planItemId: parsed.data.planItemId,
      refinePostId: parsed.data.refinePostId, variacaoDe: parsed.data.variacaoDe,
      edicao_tipo: parsed.data.edicao_tipo,
      refs: parsed.data.refs,
      refCount: count,
    },
    requestRef, run: runPostsJob,
  });
  if ("error" in started) {
    for (let i = 0; i < count; i++) {
      await admin.rpc("refund_credit_action", { p_user: session.user.id, p_request_ref: `${requestRef}:${i}` });
    }
    return NextResponse.json({ error: started.error }, { status: started.status });
  }
  return NextResponse.json({ jobId: started.jobId }, { headers: { "Cache-Control": "no-store" } });
}

/** Re-render do spec editado no editor → novos PNGs salvos no post. */
export async function PUT(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = putSchema.safeParse(await request.json().catch(() => null));
  const spec = parsed.success ? sanitizeSpec(parsed.data.spec) : null;
  if (!parsed.success || !spec) {
    return NextResponse.json({ error: "Layout inválido." }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  const { data: post } = await admin.from("social_posts").select("id,formato,images,spec,meta")
    .eq("id", parsed.data.id).eq("user_id", session.user.id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
  const { w: W, h: H } = canvasSize(String(post.formato));
  const ref = crypto.randomUUID().slice(0, 10);
  const images: string[] = [];
  for (const [i, slide] of spec.slides.entries()) {
    const hydrated = {
      ...slide,
      layers: await Promise.all(slide.layers.map(async (l) =>
        l.type === "image" && l.src?.startsWith("http")
          ? { ...l, src: (await photoToDataUrl(l.src)) ?? l.src } : l)),
    };
    const fonts = await loadArtFonts(hydrated.layers.map((l) => l.font ?? "").filter(Boolean));
    try {
      const png = Buffer.from(await new ImageResponse(
        slideElement(hydrated, spec, W, H),
        { width: W, height: H, ...(fonts.length ? { fonts } : {}) },
      ).arrayBuffer());
      const p = `social/${session.user.id}/edit-${ref}/${i + 1}.png`;
      const { error } = await admin.storage.from(BUCKET).upload(p, png, { contentType: "image/png", upsert: true });
      if (!error) images.push(admin.storage.from(BUCKET).getPublicUrl(p).data.publicUrl);
    } catch { /* slide com erro fica de fora */ }
  }
  if (!images.length) return NextResponse.json({ error: "Não foi possível renderizar a arte." }, { status: 500 });
  // Preserva a arte original — "Restaurar original" volta pra ela.
  const meta = { ...((post.meta ?? {}) as Record<string, unknown>) };
  if (!meta.original_images && Array.isArray(post.images) && post.images.length) {
    meta.original_images = post.images;
  }
  // Histórico de versões (§11) — edição manual também empilha versão;
  // v0 = a arte original na primeira edição registrada.
  const versoesPrev = Array.isArray(meta.versoes) ? meta.versoes as Record<string, unknown>[] : [];
  const v0 = { imagens: post.images, spec: post.spec ?? null, origem: "original", criado_em: null };
  const versoes = [...(versoesPrev.length ? versoesPrev : [v0]), {
    imagens: images, spec, origem: "manual",
    criado_em: new Date().toISOString(),
  }].slice(-10);
  meta.versoes = versoes;
  meta.versao_atual = versoes.length - 1;
  // O spec salvo É a versão editável vigente — senão o editor reabriria
  // o layerize antigo.
  meta.spec_editavel = spec;
  await admin.from("social_posts").update({ spec, images, status: "revisao", meta }).eq("id", post.id);
  return NextResponse.json({ images }, { headers: { "Cache-Control": "no-store" } });
}

const delSchema = z.object({ id: z.string().uuid() });

export async function DELETE(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = delSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const { data: post } = await admin.from("social_posts").select("id")
    .eq("id", parsed.data.id).eq("user_id", session.user.id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
  await admin.from("social_plan_items").update({ post_id: null, status: "planejado" })
    .eq("post_id", post.id).eq("user_id", session.user.id);
  await admin.from("social_posts").delete().eq("id", post.id);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  // Restaurar versão do histórico — volta imagens+spec da versão escolhida
  // sem apagar o histórico (§11). Sempre disponível, mesmo sem avaliação.
  if (parsed.data.versao_idx !== undefined) {
    const { data: cur } = await admin.from("social_posts").select("meta,images,spec")
      .eq("id", parsed.data.id).eq("user_id", session.user.id).maybeSingle();
    const meta = (cur?.meta && typeof cur.meta === "object" ? cur.meta : {}) as Record<string, unknown>;
    const versoes = Array.isArray(meta.versoes) ? meta.versoes as Record<string, unknown>[] : [];
    const v = versoes[parsed.data.versao_idx];
    if (!v || !Array.isArray(v.imagens) || !v.imagens.length) {
      return NextResponse.json({ error: "Versão não encontrada." }, { status: 404 });
    }
    const upd: Record<string, unknown> = {
      images: v.imagens,
      meta: { ...meta, versao_atual: parsed.data.versao_idx },
      status: "revisao",
    };
    if (v.spec && typeof v.spec === "object") {
      upd.spec = v.spec;
      (upd.meta as Record<string, unknown>).spec_editavel = v.spec;
    } else {
      delete (upd.meta as Record<string, unknown>).spec_editavel;
    }
    const { error } = await admin.from("social_posts").update(upd)
      .eq("id", parsed.data.id).eq("user_id", session.user.id);
    if (error) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  let metaPatch: Record<string, unknown> | null = null;
  if (parsed.data.avaliacao) {
    const { data: cur } = await admin.from("social_posts").select("meta")
      .eq("id", parsed.data.id).eq("user_id", session.user.id).maybeSingle();
    metaPatch = {
      ...((cur?.meta && typeof cur.meta === "object") ? cur.meta : {}),
      avaliacao_humana: {
        nota: parsed.data.avaliacao,
        motivos: parsed.data.avaliacao_motivos ?? [],
        ...(parsed.data.avaliacao_comentario?.trim()
          ? { comentario: parsed.data.avaliacao_comentario.trim().slice(0, 400) }
          : {}),
        em: new Date().toISOString(),
      },
    };
  }
  const { error } = await admin.from("social_posts").update({
    ...(parsed.data.status ? { status: parsed.data.status } : {}),
    ...(parsed.data.caption !== undefined ? { caption: parsed.data.caption } : {}),
    ...(parsed.data.data_planejada ? { data_planejada: parsed.data.data_planejada } : {}),
    ...(metaPatch ? { meta: metaPatch } : {}),
  }).eq("id", parsed.data.id).eq("user_id", session.user.id);
  if (error) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
