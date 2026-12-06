import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits } from "@/lib/social/jobs";
import { editArtImage, type ArtMode } from "@/lib/social/artgen";
import { sanitizeSpec, type ArtLayer, type ArtSpec } from "@/lib/social/layers";
import { cachedAnalysis } from "@/lib/social/editor/analyzer";
import { extractionRoute, batchTextIds } from "@/lib/social/editor/routing";
import type { ArtElement } from "@/lib/social/editor/schema";
import { fetchImageBytes, uploadEditorAsset } from "@/lib/social/editor/storage";
import { regionCheck } from "@/lib/social/editor/verification";
import { pushEdit, pushVersion } from "@/lib/social/editor/versioning";

// Decomposição especializada (V1.2) — extrai para camada APENAS o
// que a reconstrução nativa consegue representar (§3):
//   texto → camada `type:"text"` com TODA a tipografia estimada
//           (nunca recorte retangular — propriedade ausente não
//           muda a natureza do elemento)
//   forma → camada `type:"shape"` (filetes, linhas, selos, ornamentos)
//   logo  → asset oficial aprovado do workspace
//   efeito/fundo/foto/pessoa/produto → NÃO extrai: roteia para a
//           edição generativa existente (sem falsos "recortes")
// Multi-elemento: elementoIds[] ou todosTextos (§8) — UMA chamada
// generativa remove todas as regiões de uma vez (1 crédito por
// chamada). Extrações consecutivas partem do fundo já recuperado.
// Verificação §9: a recuperação é validada por REGIÃO — o interior
// dos bboxes precisa ter mudado (texto saiu) e a arte não pode ter
// divergido catastroficamente. Falhou → nada é criado, reembolso,
// sugestão de edição com IA. Nunca sobrepõe camada sobre o texto
// original nem alega extração sem mudança real.
// post.images/spec originais NÃO mudam — o resultado vive em
// meta.spec_editavel até o usuário salvar.

const schema = z.object({
  postId: z.string().uuid(),
  elementoId: z.string().min(1).max(60).optional(),
  elementoIds: z.array(z.string().min(1).max(60)).min(1).max(24).optional(),
  todosTextos: z.boolean().optional(),
  slideIdx: z.number().int().min(0).max(9).default(0),
});

/** Índice da camada-base raster de um slide (imagem full-bleed). */
function baseIdx(layers: ArtLayer[]): number {
  return layers.findIndex((l) => l.type === "image" && (l.w ?? 0) >= 90);
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.elementoId && !parsed.data.elementoIds?.length && !parsed.data.todosTextos)) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }

  const admin = createSupabaseAdminClient();
  const { data: post } = await admin.from("social_posts").select("*")
    .eq("id", parsed.data.postId).eq("user_id", session.user.id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });

  const meta = (post.meta ?? {}) as Record<string, unknown>;
  const slideIdx = Math.min(parsed.data.slideIdx, Math.max(0, (post.images?.length ?? 1) - 1));
  const artUrl = Array.isArray(post.images) ? post.images[slideIdx] : null;
  if (!artUrl) return NextResponse.json({ error: "Arte ausente." }, { status: 409 });

  const analise = cachedAnalysis(meta, artUrl);
  const all = (analise?.elementos ?? []) as ArtElement[];
  if (!all.length) {
    return NextResponse.json({ error: "Rode 'Identificar elementos' primeiro." }, { status: 409 });
  }
  const wanted = parsed.data.todosTextos
    ? batchTextIds(all)
    : parsed.data.elementoIds?.length ? parsed.data.elementoIds : [parsed.data.elementoId!];
  const els = all.filter((e) => wanted.includes(e.id));
  if (!els.length) {
    return NextResponse.json({ error: parsed.data.todosTextos
      ? "Nenhum texto detectado para converter — rode a identificação de novo."
      : "Elemento não encontrado — rode 'Identificar elementos' primeiro." }, { status: 404 });
  }

  // ── Roteamento por natureza do elemento (§3) ─────────────
  // Fotográficos/efeitos/fundo NÃO extraem — apontam a edição com IA.
  const genEls = els.filter((e) => extractionRoute(e).kind === "generative");
  const refused = els.filter((e) => extractionRoute(e).kind === "refuse");
  const convertiveis = els.filter((e) => {
    const k = extractionRoute(e).kind;
    return k === "text" || k === "shape" || k === "logo_asset";
  });
  const motivo = (e: ArtElement) => (extractionRoute(e) as { motivo?: string }).motivo ?? "";
  const genSugestao = genEls.length
    ? `"${genEls.map((e) => e.nome).join('", "')}" é conteúdo fotográfico/base — use a edição com IA`
    : null;
  if (!convertiveis.length) {
    return NextResponse.json({
      error: genSugestao ?? refused.map(motivo).join("; ") ?? "Nada para extrair.",
      sugestao_ia: genEls.length ? true : undefined,
    }, { status: 409 });
  }

  // Idempotência: já-extraídos são pulados; todos já extraídos →
  // devolve o estado atual sem cobrar nem fingir mudança.
  const extracoes = Array.isArray(meta.extracoes) ? meta.extracoes as Record<string, unknown>[] : [];
  const jaFeito = new Set(extracoes.filter((x) => x.slide === slideIdx).map((x) => x.el_id));
  const novos = convertiveis.filter((e) => !jaFeito.has(e.id));
  if (!novos.length) {
    return NextResponse.json({ post, aviso: "elemento(s) já convertido(s) em camada" }, { headers: { "Cache-Control": "no-store" } });
  }

  const requestRef = crypto.randomUUID();
  try {
    await reserveCredits(admin, {
      userId: session.user.id, action: "social_post",
      businessRef: String(post.workspace_id), requestRef,
    });
  } catch (e) {
    if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }

  const refund = () => admin.rpc("refund_credit_action", {
    p_user: session.user.id, p_request_ref: requestRef,
  }).then(() => undefined, () => undefined);

  try {
    const palette = ((post.spec as ArtSpec | null)?.palette)
      ?? { bg: "#171226", fg: "#f6f1ff", accent: "#ffc36b" };
    const avisos: string[] = [];
    if (genSugestao) avisos.push(genSugestao);
    if (novos.length < convertiveis.length) avisos.push(`${convertiveis.length - novos.length} já convertido(s) — ignorado(s)`);

    // ── 1. Camadas nativas ─────────────────────────────────
    const layers: ArtLayer[] = [];
    let logoUrl: string | null = null;
    if (novos.some((e) => e.tipo === "logo")) {
      const { data: asset } = await admin.from("social_assets")
        .select("url").eq("workspace_id", post.workspace_id)
        .eq("tipo", "logo").order("created_at", { ascending: false }).limit(1).maybeSingle();
      logoUrl = asset?.url ?? null;
    }
    for (const el of novos) {
      const route = extractionRoute(el);
      if (route.kind === "text") {
        layers.push({
          id: `ex_${el.id}`, type: "text", name: el.nome,
          text: el.texto!, x: el.bbox.x, y: el.bbox.y, w: Math.min(95, el.bbox.w),
          size: Math.max(10, el.tamanho_px ?? 32), weight: el.peso ?? 600,
          font: el.fonte_sugerida, italic: el.estilo === "italico" || el.estilo === "obliquo" || undefined,
          color: el.cor ?? "#ffffff", align: el.alinhamento ?? "left",
          uppercase: el.caixa_alta || undefined,
          lineHeight: el.entrelinhas, letterSpacing: el.espacamento,
          textShadow: el.sombra, rotation: el.rotacao || undefined,
          elementId: el.id, group: el.grupo,
          conf: el.confianca, aiEdit: true,
        });
        if (el.contorno) avisos.push(`contorno de "${el.nome}" não renderizável — ignorado`);
      } else if (route.kind === "shape") {
        layers.push({
          id: `ex_${el.id}`, type: "shape", name: el.nome, shape: route.shape,
          x: el.bbox.x, y: el.bbox.y, w: el.bbox.w, h: Math.max(0.6, el.bbox.h),
          fill: el.cor ?? palette.accent, rotation: el.rotacao || undefined,
          elementId: el.id, group: el.grupo, conf: el.confianca, aiEdit: true,
        });
      } else if (route.kind === "logo_asset") {
        if (logoUrl) {
          layers.push({
            id: `ex_${el.id}`, type: "image", name: el.nome, src: logoUrl,
            x: el.bbox.x, y: el.bbox.y, w: el.bbox.w, h: el.bbox.h,
            fit: "contain", elementId: el.id, group: el.grupo,
            conf: el.confianca, aiEdit: true,
          });
        } else {
          avisos.push(`logo "${el.nome}" sem asset oficial — mantido na arte (use a edição com IA)`);
        }
      }
    }
    if (!layers.length) {
      await refund();
      return NextResponse.json({
        error: "Não consegui converter estes elementos em camadas — a edição com IA resolve direto na imagem.",
      }, { status: 422 });
    }

    // ── 2. Recuperação do fundo (uma chamada, todas as regiões)
    const prevEditavel = sanitizeSpec(meta.spec_editavel);
    const prevSlide = prevEditavel?.slides[slideIdx];
    const prevBase = prevSlide ? baseIdx(prevSlide.layers) : -1;
    const baseAtual = prevBase >= 0 ? (prevSlide!.layers[prevBase].src ?? artUrl) : artUrl;

    const regioes = novos.map((el) =>
      `the ${el.tipo} "${el.descricao || el.nome}" near x${Math.round(el.bbox.x)}% y${Math.round(el.bbox.y)}% ` +
      `(region ${Math.round(el.bbox.w)}% x ${Math.round(el.bbox.h)}%)`).join("; ");
    const instr = [
      `Remove completely ${regioes}.`,
      "Reconstruct the background seamlessly, preserving everything else",
      "pixel-faithful: colors, gradients, lighting, textures, other texts.",
      "Do not add new elements, text or logos.",
    ].join(" ");
    const diag: string[] = [];
    const modo: ArtMode = "essencial";
    const gen = await editArtImage(baseAtual, instr, [], modo, { frame: "pontual" }, diag);

    // ── 3. Verificação por REGIÃO (§9): interior dos bboxes tem
    // que ter mudado (o conteúdo saiu) sem divergência catastrófica.
    // Falhou → NADA é criado: reembolso + oferta de edição com IA.
    // Camada sobre texto original duplicaria o conteúdo — não é
    // degradação aceitável, é falha.
    let baseUrl = baseAtual;
    if (gen) {
      const [a, b] = await Promise.all([fetchImageBytes(gen.url), fetchImageBytes(baseAtual)]);
      const check = a && b ? await regionCheck(b, a, novos.map((e) => e.bbox)) : null;
      diag.push(check ? `região Δ${check.inside_mad} fora Δ${check.outside_mad}` : "verificação indisponível");
      if (check && (!check.removed || check.catastrophic)) {
        await refund();
        return NextResponse.json({
          error: check.removed
            ? "A recuperação alterou demais a arte — operação cancelada. Tente a edição com IA para o conjunto."
            : "Não consegui reconstruir o fundo sem o(s) texto(s) — nada foi alterado. Use a edição com IA.",
          diag: diag.slice(0, 4),
        }, { status: 422 });
      }
      const raw = gen.url;
      const uploaded = raw.startsWith("data:")
        ? await uploadEditorAsset(admin, session.user.id, post.id,
            raw.slice(raw.indexOf(";base64,") + 8), `bg-${novos.map((e) => e.id).join("_").slice(0, 60)}`)
        : raw;
      if (uploaded) baseUrl = uploaded;
      else {
        await refund();
        return NextResponse.json({ error: "Falha ao guardar o fundo recuperado — nada foi alterado." }, { status: 500 });
      }
      if (check && check.outside_mad > 25) {
        avisos.push("a recuperação alterou regiões além dos textos — revise visualmente");
      }
    } else {
      // Sem recuperação não há base honesta para as camadas.
      await refund();
      return NextResponse.json({
        error: "A reconstrução do fundo falhou — nada foi alterado. Use a edição com IA.",
        diag: diag.slice(0, 4),
      }, { status: 422 });
    }

    // ── 4. Spec editável: base recuperada + camadas nativas ─
    let specEditavel: ArtSpec;
    if (prevEditavel?.slides[slideIdx]) {
      const s = prevEditavel.slides[slideIdx];
      const bi = baseIdx(s.layers);
      if (bi >= 0) s.layers[bi] = { ...s.layers[bi], src: baseUrl };
      s.layers.push(...layers);
      specEditavel = prevEditavel;
    } else {
      specEditavel = {
        v: 1, palette,
        slides: (post.images as string[]).map((img, i) => ({
          layers: [
            { id: `art${i}`, type: "image", src: i === slideIdx ? baseUrl : img,
              x: 0, y: 0, w: 100, h: 100, fit: "cover", locked: true, name: "Base" } satisfies ArtLayer,
            ...(i === slideIdx ? layers : []),
          ],
        })),
      };
    }

    // ── 5. Meta: versão + extrações + rastreabilidade ──────
    const newMeta = { ...meta };
    newMeta.spec_editavel = specEditavel;
    newMeta.layerized = true;
    newMeta.layer_provider = "editor-extract";
    newMeta.extracoes = [...extracoes, ...novos.map((el) => ({
      el_id: el.id, slide: slideIdx, layer_id: `ex_${el.id}`,
      tipo: el.tipo, recuperado: true, criado_em: new Date().toISOString(),
    }))].slice(-40);
    newMeta.versoes = pushVersion(meta,
      { imagens: post.images, spec: post.spec ?? null, criado_em: post.created_at },
      { imagens: post.images, spec: specEditavel, origem: "extracao", modelo: gen.modelo,
        instrucao: `extrair ${novos.map((e) => e.nome).join(", ")}` });
    newMeta.versao_atual = (newMeta.versoes as unknown[]).length - 1;
    newMeta.edicoes = pushEdit(meta, {
      instrucao: `extrair elemento(s) ${novos.map((e) => `"${e.nome}" (${e.tipo})`).join(", ")}`, modo: "extracao",
      modelo: gen.modelo, custo_usd: gen.costUsd ?? null,
      resultado: baseUrl, prompt_enviado: instr.slice(0, 1500),
    });

    const { data: updated } = await admin.from("social_posts")
      .update({ meta: newMeta }).eq("id", post.id).select("*").single();
    return NextResponse.json({
      post: updated ?? post, layers, base_url: baseUrl, recuperado: true,
      aviso: avisos.length ? avisos.join("; ") : null,
      diag: diag.slice(0, 4),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await refund();
    return NextResponse.json({ error: "A extração falhou — tente novamente." }, { status: 500 });
  }
}
