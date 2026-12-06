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
import { pushEdit, pushVersion } from "@/lib/social/editor/versioning";

// Decomposição real — "Extrair elemento": converte um elemento
// detectado pelo analyzer em camada editável E reconstrói o fundo
// atrás dele (uma chamada generativa de remoção — análoga ao
// finalize_text/obj + inpaint do ReDesign).
//   tipado (texto/forma) → camada nativa com props tipográficas
//   raster (foto/logo/pessoa/produto) → recorte sharp → camada imagem
// Em ambos os casos a arte base tem o elemento removido via edição
// generativa; se a recuperação falhar, a camada sobrepõe os pixels
// originais (degradação graciosa — visualmente idêntica).
// A arte achatada (post.images) NÃO muda: o resultado vive em
// meta.spec_editavel, versionado; o render sai no PUT de salvamento.
// Cobra 1 crédito social_post (custo real da chamada de imagem).

const schema = z.object({
  postId: z.string().uuid(),
  elementoId: z.string().min(1).max(60),
  slideIdx: z.number().int().min(0).max(9).default(0),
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
  const slideIdx = Math.min(parsed.data.slideIdx, Math.max(0, (post.images?.length ?? 1) - 1));
  const artUrl = Array.isArray(post.images) ? post.images[slideIdx] : null;
  if (!artUrl) return NextResponse.json({ error: "Arte ausente." }, { status: 409 });

  const analise = cachedAnalysis(meta, artUrl);
  const el = analise?.elementos.find((e: ArtElement) => e.id === parsed.data.elementoId);
  if (!el) {
    return NextResponse.json({ error: "Elemento não encontrado — rode 'Identificar elementos' primeiro." }, { status: 404 });
  }
  if (el.editabilidade === "fundo") {
    return NextResponse.json({ error: "Este elemento faz parte do fundo — peça a remoção pelo copiloto ou pela edição com IA." }, { status: 409 });
  }

  // Idempotência: elemento já extraído devolve o estado atual.
  const extracoes = Array.isArray(meta.extracoes) ? meta.extracoes as Record<string, unknown>[] : [];
  if (extracoes.some((x) => x.el_id === el.id && x.slide === slideIdx)) {
    return NextResponse.json({ post }, { headers: { "Cache-Control": "no-store" } });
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
    // ── 1. Camada extraída ─────────────────────────────────
    let layer: ArtLayer | null = null;
    if (el.editabilidade === "tipado" && el.tipo === "texto" && el.texto) {
      layer = {
        id: `ex_${el.id}`, type: "text", name: el.nome,
        text: el.texto, x: el.bbox.x, y: el.bbox.y, w: Math.min(95, el.bbox.w),
        size: Math.max(10, el.tamanho_px ?? 32), weight: el.peso ?? 600,
        color: el.cor ?? "#ffffff", align: el.alinhamento ?? "left",
        uppercase: el.caixa_alta || undefined, conf: el.confianca, aiEdit: true,
      };
    } else {
      // Raster: recorte da região → asset próprio → camada imagem.
      const buf = await fetchImageBytes(artUrl);
      if (buf) {
        const img = sharp(buf);
        const md = await img.metadata();
        const W = md.width ?? 0, H = md.height ?? 0;
        if (W > 0 && H > 0) {
          const left = Math.max(0, Math.round((el.bbox.x / 100) * W));
          const top = Math.max(0, Math.round((el.bbox.y / 100) * H));
          const width = Math.min(W - left, Math.round((el.bbox.w / 100) * W));
          const height = Math.min(H - top, Math.round((el.bbox.h / 100) * H));
          if (width >= 8 && height >= 8) {
            const crop = await img.extract({ left, top, width, height }).png().toBuffer();
            const url = await uploadEditorAsset(admin, session.user.id, post.id, crop, `crop-${el.id}`);
            if (url) {
              layer = {
                id: `ex_${el.id}`, type: "image", name: el.nome, src: url,
                x: el.bbox.x, y: el.bbox.y, w: el.bbox.w, h: el.bbox.h,
                fit: "cover", conf: el.confianca,
              };
            }
          }
        }
      }
    }
    if (!layer) {
      await refund();
      return NextResponse.json({ error: "Não consegui isolar este elemento — tente a edição com IA." }, { status: 422 });
    }

    // ── 2. Recuperação do fundo (generativa) ───────────────
    const modo: ArtMode = "essencial";
    const instr = [
      `Remove completely the ${el.tipo} described as "${el.descricao || el.nome}"`,
      `located around x${Math.round(el.bbox.x)}% y${Math.round(el.bbox.y)}% of the canvas`,
      `(region ${Math.round(el.bbox.w)}% x ${Math.round(el.bbox.h)}%).`,
      "Reconstruct the background seamlessly, preserving everything else",
      "pixel-faithful: colors, gradients, lighting, textures, other texts.",
      "Do not add new elements, text or logos.",
    ].join(" ");
    const diag: string[] = [];
    const gen = await editArtImage(artUrl, instr, [], modo, { frame: "pontual" }, diag);
    let baseUrl = artUrl;
    if (gen) {
      const raw = gen.url;
      if (raw.startsWith("data:")) {
        const sep = raw.indexOf(";base64,");
        baseUrl = sep > 0
          ? (await uploadEditorAsset(admin, session.user.id, post.id, raw.slice(sep + 8), `bg-${el.id}`)) ?? artUrl
          : artUrl;
      } else {
        baseUrl = raw;
      }
    }
    const aviso = gen ? null : "fundo não recuperado — camada sobrepõe a arte original";

    // ── 3. Spec editável: base recuperada + camada ─────────
    const palette = ((post.spec as ArtSpec | null)?.palette)
      ?? { bg: "#171226", fg: "#f6f1ff", accent: "#ffc36b" };
    const prevEditavel = sanitizeSpec(meta.spec_editavel);
    let specEditavel: ArtSpec;
    if (prevEditavel?.slides[slideIdx]) {
      const s = prevEditavel.slides[slideIdx];
      // Troca a camada-base raster pela versão recuperada e empilha a
      // camada extraída por cima de tudo.
      const baseIdx = s.layers.findIndex((l) => l.type === "image" && (l.w ?? 0) >= 90);
      if (baseIdx >= 0 && gen) s.layers[baseIdx] = { ...s.layers[baseIdx], src: baseUrl };
      s.layers.push(layer);
      specEditavel = prevEditavel;
    } else {
      specEditavel = {
        v: 1, palette,
        slides: (post.images as string[]).map((img, i) => ({
          layers: [
            { id: `art${i}`, type: "image", src: i === slideIdx ? baseUrl : img,
              x: 0, y: 0, w: 100, h: 100, fit: "cover", locked: true, name: "Base" } satisfies ArtLayer,
            ...(i === slideIdx ? [layer as ArtLayer] : []),
          ],
        })),
      };
    }

    // ── 4. Meta: versão + extração + rastreabilidade ───────
    const newMeta = { ...meta };
    newMeta.spec_editavel = specEditavel;
    newMeta.layerized = true;
    newMeta.layer_provider = "editor-extract";
    newMeta.extracoes = [...extracoes, {
      el_id: el.id, slide: slideIdx, layer_id: layer.id,
      tipo: el.tipo, recuperado: Boolean(gen), criado_em: new Date().toISOString(),
    }];
    newMeta.versoes = pushVersion(meta,
      { imagens: post.images, spec: post.spec ?? null, criado_em: post.created_at },
      { imagens: post.images, spec: specEditavel, origem: "extracao", modelo: gen?.modelo ?? null, instrucao: `extrair ${el.nome}` });
    newMeta.versao_atual = (newMeta.versoes as unknown[]).length - 1;
    newMeta.edicoes = pushEdit(meta, {
      instrucao: `extrair elemento "${el.nome}" (${el.tipo})`, modo: "extracao",
      modelo: gen?.modelo ?? "sharp-crop", custo_usd: gen?.costUsd ?? null,
      resultado: baseUrl, prompt_enviado: instr.slice(0, 1500),
    });

    const { data: updated } = await admin.from("social_posts")
      .update({ meta: newMeta }).eq("id", post.id).select("*").single();
    return NextResponse.json({
      post: updated ?? post, layer, base_url: baseUrl,
      aviso, diag: diag.slice(0, 4),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await refund();
    return NextResponse.json({ error: "A extração falhou — tente novamente." }, { status: 500 });
  }
}
