import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ImageResponse } from "next/og";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { supabasePublicConfig } from "@/lib/auth/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { refundCreditAction } from "@/lib/billing/refund";
import { POST_PRESETS, postBriefFor, type PostPreset } from "@/lib/posts/presets";
import { buildSpec, sanitizePalette, sanitizeSpec, type PostSpec, type SlideSpec } from "@/lib/posts/layout";
import { slideElement } from "@/lib/posts/render";
import { sniffImageMime } from "@/lib/social/layers";

// Gerador de posts (Instagram/WhatsApp) por lead ou direto do estúdio:
// a IA escreve a copy (slides + legenda + paleta) via generate_post
// (2 créditos, cobrada na edge) e aqui os slides viram PNG determinístico.
// O PostSpec editável vai junto no conteúdo — o editor visual do estúdio
// trabalha em cima dele e PUT re-renderiza depois da edição.

const IMG_RE = /^https?:\/\/[^\s"'<>]+$/i;
const IG_RE = /^[a-z0-9._]{1,30}$/i;

const bodySchema = z.object({
  leadId: z.string().uuid().optional(),
  preset: z.enum(POST_PRESETS).optional(),
  prompt: z.string().max(2000).optional(),
  formato: z.enum(["feed", "portrait", "carousel"]).default("feed"),
  slides: z.number().int().min(2).max(6).optional(),
  ig: z.string().max(60).optional(),
  refImages: z.array(z.string().max(1200)).max(3).optional(),
  biz: z.object({
    nome: z.string().trim().min(2).max(120),
    nicho: z.string().trim().max(120).optional(),
    cidade: z.string().trim().max(120).optional(),
  }).optional(),
  lang: z.string().max(10).optional(),
});

const BUCKET = "site-assets";

/** Últimas fotos do perfil do Instagram via ScrapeCreators (mesma API das edges). */
async function igPhotos(handle: string): Promise<string[]> {
  const key = process.env.SCRAPECREATORS_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch(
      `https://api.scrapecreators.com/v1/instagram/user/posts?handle=${encodeURIComponent(handle)}`,
      { headers: { "x-api-key": key, accept: "application/json" }, signal: AbortSignal.timeout(20_000) },
    );
    if (!res.ok) return [];
    const d = await res.json().catch(() => null) as { posts?: unknown[] } | null;
    const nodes = (Array.isArray(d?.posts) ? d!.posts : [])
      .map((p) => (p && typeof p === "object" ? (p as Record<string, unknown>).node ?? p : null))
      .filter((p): p is Record<string, unknown> => Boolean(p));
    const out: string[] = [];
    const push = (v: unknown) => {
      if (typeof v === "string" && IMG_RE.test(v) && out.length < 6 && !out.includes(v)) out.push(v);
    };
    for (const n of nodes) {
      const kids = (n.edge_sidecar_to_children as { edges?: { node?: Record<string, unknown> }[] } | undefined)?.edges;
      if (Array.isArray(kids) && kids.length) {
        for (const k of kids) push(k.node?.display_url);
      } else {
        push(n.display_url ?? n.thumbnail_src);
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function photoToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!ct.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 8 * 1024 * 1024) return null;
    const b = Buffer.from(buf);
    return `data:${sniffImageMime(b) ?? ct};base64,${b.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Renderiza um SlideSpec — foto remota vira data URL (satori não baixa). */
async function renderSlidePng(
  s: SlideSpec, palette: PostSpec["palette"], biz: string,
  index: number, total: number, W: number, H: number,
): Promise<Buffer> {
  let photo = s.photo ?? null;
  if (photo && photo.startsWith("http")) {
    photo = (await photoToDataUrl(photo)) ?? null;
  }
  const el = slideElement({ ...s, photo }, palette, biz, index, total, W, H);
  return Buffer.from(await new ImageResponse(el, { width: W, height: H }).arrayBuffer());
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.preset && !parsed.data.prompt?.trim() && !parsed.data.biz)) {
    return NextResponse.json({ error: "Escolha um formato de post ou descreva o que quer." }, { status: 400 });
  }
  const { leadId, preset, prompt, formato } = parsed.data;
  const slideCount = formato === "carousel" ? (parsed.data.slides ?? 4) : 1;

  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }

  // Negócio: lead do usuário (RLS) ou dados digitados no estúdio.
  let biz: { nome: string; nicho: string; cidade: string; telefone: string | null; site: string | null; instagram: string | null; serviceSlug: string; businessRef: string } | null = null;
  let leadUserId: string | null = null;
  const photoUrls = new Set<string>();
  const addUrl = (u: unknown) => {
    if (typeof u === "string" && IMG_RE.test(u) && !u.includes(".svg")) photoUrls.add(u);
  };
  for (const u of parsed.data.refImages ?? []) addUrl(u);

  const admin = createSupabaseAdminClient();
  let ig = (parsed.data.ig ?? "").replace(/^@/, "").trim().toLowerCase();
  if (!IG_RE.test(ig)) ig = "";

  if (leadId) {
    // Lookup via service role: RLS esconde lead de outro dono, mas admin
    // precisa gerar post no workspace de qualquer lead (leads_admin_read).
    const { data: lead } = await admin.from("leads").select("*").eq("id", leadId).maybeSingle();
    if (!lead || (lead.user_id !== session.user.id && session.profile?.role !== "admin")) {
      return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
    }
    leadUserId = lead.user_id as string;
    const dados = (lead.dados ?? {}) as Record<string, unknown>;
    const igd = (dados.ig ?? {}) as Record<string, unknown>;
    biz = {
      nome: lead.nome ?? "", nicho: lead.categoria ?? "negócio local",
      cidade: [lead.cidade, lead.uf].filter(Boolean).join(" - "),
      telefone: lead.telefone ?? null, site: lead.site ?? null,
      instagram: lead.instagram ?? null,
      serviceSlug: "social", businessRef: lead.id,
    };
    addUrl(lead.imagem);
    addUrl(igd.foto);
    if (Array.isArray(dados.fotos)) dados.fotos.slice(0, 6).forEach(addUrl);
    // Assets do site já gerado pro lead.
    const { data: sites } = await admin
      .from("sites").select("config").eq("lead_id", leadId).limit(2);
    for (const s of sites ?? []) {
      for (const m of JSON.stringify(s.config ?? {}).matchAll(
        /https:\/\/[^"'\s)]*\/site-assets\/[^"'\s)]+/g)) {
        addUrl(m[0]);
      }
    }
    if (!ig && lead.instagram) {
      const h = String(lead.instagram).replace(/^.*instagram\.com\//, "").replace(/[/?].*$/, "").replace(/^@/, "").trim().toLowerCase();
      if (IG_RE.test(h)) ig = h;
    }
  } else if (parsed.data.biz) {
    const b = parsed.data.biz;
    biz = {
      nome: b.nome, nicho: b.nicho?.trim() || "negócio local",
      cidade: b.cidade?.trim() ?? "", telefone: null, site: null,
      instagram: ig ? `@${ig}` : null,
      serviceSlug: "social", businessRef: `post-studio:${session.user.id}`,
    };
  }
  if (!biz) return NextResponse.json({ error: "Informe o estabelecimento." }, { status: 400 });

  // Copy via edge — a reserva de créditos acontece lá (generate_post).
  const requestRef = crypto.randomUUID();
  const config = supabasePublicConfig();
  const promptParts = [
    postBriefFor(preset as PostPreset | undefined),
    prompt?.trim() ?? "",
  ].filter(Boolean);
  const upstream = config && session.accessToken
    ? await fetch(`${config.url}/functions/v1/ai-generate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        apikey: config.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "generate_post",
        serviceSlug: biz.serviceSlug,
        businessRef: biz.businessRef,
        requestRef,
        prompt: promptParts.join(". ") || "Post de divulgação do estabelecimento",
        lang: parsed.data.lang ?? "pt",
        context: {
          preset: preset ?? "livre",
          formato,
          slides: slideCount,
          nome: biz.nome,
          nicho: biz.nicho,
          cidade: biz.cidade,
          telefone: biz.telefone,
          site: biz.site,
          ig: ig || undefined,
        },
      }),
      signal: AbortSignal.timeout(120_000),
    }).catch(() => null)
    : null;
  if (!upstream) {
    await refundCreditAction(admin, session.user.id, requestRef);
    return NextResponse.json({ error: "Serviço indisponível no momento." }, { status: 500 });
  }
  const gen = (await upstream.json().catch(() => null)) as {
    conteudo?: string; modelo?: string; fotosIg?: unknown; error?: string; message?: string;
  } | null;
  if (!upstream.ok || !gen?.conteudo) {
    await refundCreditAction(admin, session.user.id, requestRef);
    return NextResponse.json(
      { error: gen?.error ?? gen?.message ?? "A ação não pôde ser concluída." },
      { status: upstream.status >= 500 ? 500 : upstream.status },
    );
  }

  let postData: { slides: { kicker?: string; title: string; text?: string; badge?: string }[]; caption: string; hashtags: string; palette?: unknown };
  try {
    postData = JSON.parse(gen.conteudo);
  } catch {
    return NextResponse.json({ error: "A IA respondeu fora do formato — tente novamente." }, { status: 502 });
  }
  const slides = (Array.isArray(postData.slides) ? postData.slides : [])
    .filter((s) => s && (s.title || s.text))
    .slice(0, slideCount);
  if (!slides.length) {
    return NextResponse.json({ error: "A IA respondeu fora do formato — tente novamente." }, { status: 502 });
  }
  const palette = sanitizePalette(postData.palette);
  if (Array.isArray(gen.fotosIg)) gen.fotosIg.slice(0, 6).forEach(addUrl);

  // Fotos candidatas, por prioridade: referências do usuário → IG do @ →
  // fotos do lead/site. O spec guarda URLs; na render viram data URL.
  const refList = (parsed.data.refImages ?? []).filter((u) => IMG_RE.test(u));
  const igPics = ig ? await igPhotos(ig) : [];
  const photos = [...new Set([...refList, ...igPics, ...photoUrls])].slice(0, 8);
  const spec = buildSpec(slides, palette, photos, formato);

  const W = 1080;
  const H = formato === "feed" ? 1080 : 1350;
  const ref = crypto.randomUUID().slice(0, 12);
  const images: string[] = [];
  for (const [i, s] of spec.slides.entries()) {
    const png = await renderSlidePng(s, palette, biz.nome, i, spec.slides.length, W, H).catch(() => null);
    if (!png) continue;
    const p = `posts/${session.user.id}/${ref}/${i + 1}.png`;
    const { error } = await admin.storage.from(BUCKET).upload(p, png, {
      contentType: "image/png", upsert: true,
    });
    if (error) continue;
    images.push(admin.storage.from(BUCKET).getPublicUrl(p).data.publicUrl);
  }
  if (!images.length) {
    return NextResponse.json({ error: "Não foi possível montar o post." }, { status: 500 });
  }

  const caption = typeof postData.caption === "string" ? postData.caption : "";
  const hashtags = typeof postData.hashtags === "string" ? postData.hashtags : "";
  const conteudo = JSON.stringify({
    images, caption, hashtags, formato,
    preset: preset ?? "livre", spec, photos,
  });

  // Com lead: vira output permanente do lead. Sem lead (estúdio): retorna
  // direto — a pessoa baixa na hora.
  let output: { id: string; tipo: string; modelo: string | null; created_at: string } | null = null;
  if (leadId) {
    // O output fica com o dono do lead — admin gerando pro lead de outro
    // usuário grava no nome do dono (aparece nas criações dele).
    const { data } = await admin.from("lead_outputs").insert({
      lead_id: leadId, user_id: leadUserId ?? session.user.id,
      tipo: "generate_post", conteudo, modelo: gen.modelo ?? null,
    }).select("id,tipo,modelo,created_at").single();
    output = data ?? null;
  }

  return NextResponse.json({
    images, caption, hashtags, spec, photos,
    output: output ?? undefined,
  }, { headers: { "Cache-Control": "no-store" } });
}

/** Carrega um post salvo (spec + imagens) pro editor do estúdio. */
export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "ID ausente." }, { status: 400 });
  const row = await createSupabaseAdminClient().from("lead_outputs")
    .select("id,lead_id,user_id,tipo,conteudo").eq("id", id).eq("tipo", "generate_post").maybeSingle()
    .then((r) => r.data);
  if (!row || (row.user_id !== session.user.id && session.profile?.role !== "admin")) {
    return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
  }
  let c: Record<string, unknown> = {};
  try { c = JSON.parse(row.conteudo) as Record<string, unknown>; } catch { /* formato antigo */ }
  return NextResponse.json({
    id: row.id, leadId: row.lead_id,
    images: Array.isArray(c.images) ? c.images : [],
    caption: typeof c.caption === "string" ? c.caption : "",
    hashtags: typeof c.hashtags === "string" ? c.hashtags : "",
    formato: typeof c.formato === "string" ? c.formato : "feed",
    spec: c.spec ?? null,
    photos: Array.isArray(c.photos) ? c.photos : [],
  });
}

/** Re-renderiza um spec editado no estúdio e atualiza o post salvo. */
export async function PUT(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });

  const putSchema = z.object({
    id: z.string().uuid().optional(),
    spec: z.unknown(),
    formato: z.enum(["feed", "portrait", "carousel"]).default("feed"),
    biz: z.string().max(120).optional(),
  });
  const parsed = putSchema.safeParse(await request.json().catch(() => null));
  const spec = parsed.success ? sanitizeSpec(parsed.data.spec) : null;
  if (!parsed.success || !spec) {
    return NextResponse.json({ error: "Layout inválido." }, { status: 400 });
  }
  const { id, formato } = parsed.data;

  // Nome do negócio: do body ou do lead dono do output.
  const admin = createSupabaseAdminClient();
  let nome = parsed.data.biz?.trim() ?? "";
  let existing: Record<string, unknown> | null = null;
  if (id) {
    const { data: row } = await admin.from("lead_outputs")
      .select("id,lead_id,user_id,tipo,conteudo,leads(nome)")
      .eq("id", id).eq("tipo", "generate_post").maybeSingle();
    if (!row || (row.user_id !== session.user.id && session.profile?.role !== "admin")) {
      return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
    }
    existing = row as unknown as Record<string, unknown>;
    nome = nome || String((row.leads as { nome?: string } | null)?.nome ?? "");
  }
  if (!nome) nome = "SeekerAi";

  const W = 1080;
  const H = formato === "feed" ? 1080 : 1350;
  const ref = crypto.randomUUID().slice(0, 12);
  const images: string[] = [];
  for (const [i, s] of spec.slides.entries()) {
    const png = await renderSlidePng(s, spec.palette, nome, i, spec.slides.length, W, H).catch(() => null);
    if (!png) continue;
    const p = `posts/${session.user.id}/${ref}/${i + 1}.png`;
    const { error } = await admin.storage.from(BUCKET).upload(p, png, {
      contentType: "image/png", upsert: true,
    });
    if (error) continue;
    images.push(admin.storage.from(BUCKET).getPublicUrl(p).data.publicUrl);
  }
  if (!images.length) {
    return NextResponse.json({ error: "Não foi possível montar o post." }, { status: 500 });
  }

  if (id && existing) {
    let c: Record<string, unknown> = {};
    try { c = JSON.parse(String(existing.conteudo)) as Record<string, unknown>; } catch { /* segue */ }
    const conteudo = JSON.stringify({ ...c, images, spec, formato });
    await admin.from("lead_outputs").update({ conteudo }).eq("id", id);
  }
  return NextResponse.json({ images }, { headers: { "Cache-Control": "no-store" } });
}
