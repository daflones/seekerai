import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits } from "@/lib/social/jobs";
import { editArtImage, type ArtMode } from "@/lib/social/artgen";
import { sanitizeSpec, type ArtLayer, type ArtSpec } from "@/lib/social/layers";
import { cachedAnalysis } from "@/lib/social/editor/analyzer";
import type { ArtElement } from "@/lib/social/editor/schema";
import { fetchImageBytes, uploadEditorAsset } from "@/lib/social/editor/storage";
import { compareArtwork } from "@/lib/social/editor/verification";
import { pushEdit, pushVersion } from "@/lib/social/editor/versioning";

// Decomposição real — "Extrair elemento(s)": converte elementos
// detectados pelo analyzer em camadas editáveis E reconstrói o fundo
// atrás deles (uma chamada generativa de remoção — análoga ao
// finalize_text/obj + inpaint do ReDesign).
//   tipado (texto/forma) → camada nativa com TODA a tipografia
//                          estimada (família catalogada, peso, itálico,
//                          tracking, entrelinha, cor, sombra, rotação)
//   raster (foto/logo/pessoa/produto/texto sem conteúdo) → recorte
//                          sharp dos pixels originais → camada imagem
// Multi-elemento: elementoIds[] (grupo do analyzer) — uma só chamada
// generativa remove todas as regiões de uma vez.
// Extrações consecutivas: o inpaint parte do fundo já recuperado no
// spec_editavel (a 2ª extração nasce do resultado da 1ª).
// Honestidade: só cobra quando produz camada real; se a recuperação
// do fundo falhar ou divergir (verificação por diff de pixels), a
// camada fica sobre os pixels originais com aviso explícito — nunca
// alega extração sem mudança real.
// A arte achatada (post.images) NÃO muda: o resultado vive em
// meta.spec_editavel, versionado; o render sai no PUT de salvamento.
// Cobra 1 crédito social_post por chamada (uma remoção generativa).

const schema = z.object({
  postId: z.string().uuid(),
  elementoId: z.string().min(1).max(60).optional(),
  elementoIds: z.array(z.string().min(1).max(60)).min(1).max(8).optional(),
  slideIdx: z.number().int().min(0).max(9).default(0),
});

/** Índice da camada-base raster de um slide (imagem full-bleed). */
function baseIdx(layers: ArtLayer[]): number {
  return layers.findIndex((l) => l.type === "image" && (l.w ?? 0) >= 90);
}

/** Recorte sharp da região do elemento na arte original. */
async function cropElement(admin: ReturnType<typeof createSupabaseAdminClient>,
  userId: string, postId: string, artBuf: Buffer, el: ArtElement): Promise<ArtLayer | null> {
  const img = sharp(artBuf);
  const md = await img.metadata();
  const W = md.width ?? 0, H = md.height ?? 0;
  if (!W || !H) return null;
  const left = Math.max(0, Math.round((el.bbox.x / 100) * W));
  const top = Math.max(0, Math.round((el.bbox.y / 100) * H));
  const width = Math.min(W - left, Math.round((el.bbox.w / 100) * W));
  const height = Math.min(H - top, Math.round((el.bbox.h / 100) * H));
  if (width < 8 || height < 8) return null;
  const crop = await img.extract({ left, top, width, height }).png().toBuffer();
  const url = await uploadEditorAsset(admin, userId, postId, crop, `crop-${el.id}`);
  return url ? {
    id: `ex_${el.id}`, type: "image", name: el.nome, src: url,
    x: el.bbox.x, y: el.bbox.y, w: el.bbox.w, h: el.bbox.h,
    fit: "cover", conf: el.confianca, elementId: el.id, group: el.grupo,
    rotation: el.rotacao || undefined, aiEdit: true,
  } : null;
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.elementoId && !parsed.data.elementoIds?.length)) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const wanted = parsed.data.elementoIds?.length ? parsed.data.elementoIds : [parsed.data.elementoId!];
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
  const els = all.filter((e) => wanted.includes(e.id));
  if (!els.length) {
    return NextResponse.json({ error: "Elemento não encontrado — rode 'Identificar elementos' primeiro." }, { status: 404 });
  }
  if (els.some((e) => e.editabilidade === "fundo")) {
    return NextResponse.json({ error: "Este elemento faz parte do fundo — peça a remoção pelo copiloto ou pela edição com IA." }, { status: 409 });
  }

  // Idempotência + honestidade: já-extraídos são pulados; se TODOS já
  // foram, devolve o estado atual sem cobrar nem fingir mudança.
  const extracoes = Array.isArray(meta.extracoes) ? meta.extracoes as Record<string, unknown>[] : [];
  const jaFeito = new Set(extracoes.filter((x) => x.slide === slideIdx).map((x) => x.el_id));
  const novos = els.filter((e) => !jaFeito.has(e.id));
  if (!novos.length) {
    return NextResponse.json({ post, aviso: "elemento já extraído" }, { headers: { "Cache-Control": "no-store" } });
  }
  const avisos: string[] = [];
  if (novos.length < els.length) avisos.push(`${els.length - novos.length} elemento(s) já extraído(s) — ignorado(s)`);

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
    // ── 1. Camadas extraídas ───────────────────────────────
    // Texto tipado COM conteúdo → camada nativa com tipografia
    // completa. Qualquer outro caso → recorte real dos pixels (o texto
    // sem conteúdo detectado vira imagem — camada real, honesta).
    const layers: ArtLayer[] = [];
    const artBuf = await fetchImageBytes(artUrl);
    for (const el of novos) {
      let layer: ArtLayer | null = null;
      if (el.editabilidade === "tipado" && el.tipo === "texto" && el.texto) {
        layer = {
          id: `ex_${el.id}`, type: "text", name: el.nome,
          text: el.texto, x: el.bbox.x, y: el.bbox.y, w: Math.min(95, el.bbox.w),
          size: Math.max(10, el.tamanho_px ?? 32), weight: el.peso ?? 600,
          font: el.fonte_sugerida, italic: el.estilo === "italico" || el.estilo === "obliquo" || undefined,
          color: el.cor ?? "#ffffff", align: el.alinhamento ?? "left",
          uppercase: el.caixa_alta || undefined,
          lineHeight: el.entrelinhas, letterSpacing: el.espacamento,
          textShadow: el.sombra, rotation: el.rotacao || undefined,
          elementId: el.id, group: el.grupo,
          conf: el.confianca, aiEdit: true,
        };
        if (el.contorno) avisos.push(`contorno de "${el.nome}" não renderizável — ignorado`);
      } else if (artBuf) {
        layer = await cropElement(admin, session.user.id, post.id, artBuf, el);
      }
      if (layer) layers.push(layer);
      else avisos.push(`não consegui isolar "${el.nome}"`);
    }
    if (!layers.length) {
      await refund();
      return NextResponse.json({ error: "Não consegui isolar este elemento — tente a edição com IA." }, { status: 422 });
    }

    // ── 2. Recuperação do fundo (generativa) ───────────────
    // Base: o fundo JÁ recuperado do spec_editavel (extrações
    // consecutivas), ou a arte original na primeira extração.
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

    // Verificação integrada: a recuperação não pode destruir a arte —
    // diff médio vs. a base atual deve ficar baixo (região pequena).
    let baseUrl = baseAtual;
    let recuperado = false;
    if (gen) {
      const [a, b] = await Promise.all([
        fetchImageBytes(gen.url), fetchImageBytes(baseAtual),
      ]);
      const recon = a && b ? await compareArtwork(a, b) : null;
      if (recon && recon.score < 0.5) {
        avisos.push("recuperação do fundo divergiu da arte — mantido o fundo anterior");
        diag.push(`recon ${recon.score.toFixed(2)} < 0.5`);
      } else {
        const raw = gen.url;
        const uploaded = raw.startsWith("data:")
          ? await uploadEditorAsset(admin, session.user.id, post.id,
              raw.slice(raw.indexOf(";base64,") + 8), `bg-${novos.map((e) => e.id).join("_")}`)
          : raw;
        baseUrl = uploaded ?? baseAtual;
        recuperado = Boolean(uploaded);
        if (!uploaded) avisos.push("recuperação gerada mas não armazenada — mantido o fundo anterior");
      }
    }
    if (!recuperado && gen === null) {
      avisos.push("fundo não recuperado — a(s) camada(s) sobrepõe(m) os pixels originais");
    }

    // ── 3. Spec editável: base recuperada + camadas ────────
    const palette = ((post.spec as ArtSpec | null)?.palette)
      ?? { bg: "#171226", fg: "#f6f1ff", accent: "#ffc36b" };
    let specEditavel: ArtSpec;
    if (prevEditavel?.slides[slideIdx]) {
      const s = prevEditavel.slides[slideIdx];
      const bi = baseIdx(s.layers);
      if (bi >= 0 && recuperado) s.layers[bi] = { ...s.layers[bi], src: baseUrl };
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

    // ── 4. Meta: versão + extrações + rastreabilidade ──────
    const newMeta = { ...meta };
    newMeta.spec_editavel = specEditavel;
    newMeta.layerized = true;
    newMeta.layer_provider = "editor-extract";
    newMeta.extracoes = [...extracoes, ...novos.map((el) => ({
      el_id: el.id, slide: slideIdx, layer_id: `ex_${el.id}`,
      tipo: el.tipo, recuperado, criado_em: new Date().toISOString(),
    }))].slice(-40);
    newMeta.versoes = pushVersion(meta,
      { imagens: post.images, spec: post.spec ?? null, criado_em: post.created_at },
      { imagens: post.images, spec: specEditavel, origem: "extracao", modelo: gen?.modelo ?? null,
        instrucao: `extrair ${novos.map((e) => e.nome).join(", ")}` });
    newMeta.versao_atual = (newMeta.versoes as unknown[]).length - 1;
    newMeta.edicoes = pushEdit(meta, {
      instrucao: `extrair elemento(s) ${novos.map((e) => `"${e.nome}" (${e.tipo})`).join(", ")}`, modo: "extracao",
      modelo: gen?.modelo ?? "sharp-crop", custo_usd: gen?.costUsd ?? null,
      resultado: baseUrl, prompt_enviado: instr.slice(0, 1500),
    });

    const { data: updated } = await admin.from("social_posts")
      .update({ meta: newMeta }).eq("id", post.id).select("*").single();
    return NextResponse.json({
      post: updated ?? post, layers, base_url: baseUrl,
      recuperado, aviso: avisos.length ? avisos.join("; ") : null,
      diag: diag.slice(0, 4),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await refund();
    return NextResponse.json({ error: "A extração falhou — tente novamente." }, { status: 500 });
  }
}
