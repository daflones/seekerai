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
import { pickLayout, sanitizePalette, slideElement, type PostSlide } from "@/lib/posts/render";

// Gerador de posts (Instagram/WhatsApp) por lead: a IA escreve a copy
// (slides + legenda + paleta) via ação generate_post (2 créditos, cobrada
// na edge) e aqui os slides viram PNG determinístico com a foto real do
// estabelecimento — carrossel até 6, feed 1:1 e portrait 4:5.

const bodySchema = z.object({
  leadId: z.string().uuid(),
  preset: z.enum(POST_PRESETS).optional(),
  prompt: z.string().max(2000).optional(),
  formato: z.enum(["feed", "portrait", "carousel"]).default("feed"),
  slides: z.number().int().min(2).max(6).optional(),
});

const BUCKET = "site-assets";

async function photoToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!ct.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 8 * 1024 * 1024) return null;
    return `data:${ct};base64,${Buffer.from(buf).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.preset && !parsed.data.prompt?.trim())) {
    return NextResponse.json({ error: "Escolha um formato de post ou descreva o que quer." }, { status: 400 });
  }
  const { leadId, preset, prompt, formato } = parsed.data;
  const slideCount = formato === "carousel" ? (parsed.data.slides ?? 4) : 1;

  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }

  // O lead é do usuário (RLS) — a copy sai com os dados dele.
  const { data: lead } = await session.supabase
    .from("leads").select("*").eq("id", leadId).eq("user_id", session.user.id).maybeSingle();
  if (!lead) return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });

  // Fotos reais disponíveis: Maps, Instagram e assets do site gerado.
  const dados = (lead.dados ?? {}) as Record<string, unknown>;
  const ig = (dados.ig ?? {}) as Record<string, unknown>;
  const photoUrls = new Set<string>();
  const addUrl = (u: unknown) => {
    if (typeof u === "string" && /^https?:\/\//.test(u) && !u.includes(".svg")) photoUrls.add(u);
  };
  addUrl(lead.imagem);
  addUrl(ig.foto);
  if (Array.isArray(dados.fotos)) dados.fotos.slice(0, 6).forEach(addUrl);
  const admin = createSupabaseAdminClient();
  {
    const { data: sites } = await admin
      .from("sites").select("config").eq("lead_id", leadId).limit(2);
    for (const s of sites ?? []) {
      for (const m of JSON.stringify(s.config ?? {}).matchAll(
        /https:\/\/[^"'\s)]*\/site-assets\/[^"'\s)]+/g)) {
        addUrl(m[0]);
      }
    }
  }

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
        serviceSlug: lead.service_slug,
        businessRef: lead.id,
        requestRef,
        prompt: promptParts.join(". ") || "Post de divulgação do estabelecimento",
        context: {
          preset: preset ?? "livre",
          formato,
          slides: slideCount,
          nome: lead.nome,
          nicho: lead.categoria,
          cidade: [lead.cidade, lead.uf].filter(Boolean).join(" - "),
          telefone: lead.telefone,
          site: lead.site,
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
    conteudo?: string; modelo?: string; error?: string; message?: string;
  } | null;
  if (!upstream.ok || !gen?.conteudo) {
    await refundCreditAction(admin, session.user.id, requestRef);
    return NextResponse.json(
      { error: gen?.error ?? gen?.message ?? "A ação não pôde ser concluída." },
      { status: upstream.status >= 500 ? 500 : upstream.status },
    );
  }

  let postData: { slides: PostSlide[]; caption: string; hashtags: string; palette?: unknown };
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

  // Fotos em data URL (satori não baixa remoto de forma confiável).
  const photos: (string | null)[] = [];
  for (const u of [...photoUrls].slice(0, 3)) {
    const d = await photoToDataUrl(u);
    if (d) photos.push(d);
  }

  const W = 1080;
  const H = formato === "portrait" ? 1350 : 1080;
  const ref = crypto.randomUUID().slice(0, 12);
  const images: string[] = [];
  for (let i = 0; i < slides.length; i++) {
    const photo = photos[i % Math.max(photos.length, 1)] ?? null;
    const el = slideElement({
      slide: slides[i], palette, photo,
      bizName: lead.nome ?? "", index: i, total: slides.length,
      width: W, height: H,
      layout: pickLayout(i, slides.length, Boolean(photo)),
    });
    const png = Buffer.from(await new ImageResponse(el, { width: W, height: H }).arrayBuffer());
    const path = `posts/${session.user.id}/${ref}/${i + 1}.png`;
    const { error } = await admin.storage.from(BUCKET).upload(path, png, {
      contentType: "image/png", upsert: true,
    });
    if (error) continue;
    images.push(admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
  }
  if (!images.length) {
    return NextResponse.json({ error: "Não foi possível montar o post." }, { status: 500 });
  }

  const conteudo = JSON.stringify({
    images,
    caption: typeof postData.caption === "string" ? postData.caption : "",
    hashtags: typeof postData.hashtags === "string" ? postData.hashtags : "",
    formato,
    preset: preset ?? "livre",
  });
  const { data: output } = await session.supabase.from("lead_outputs").insert({
    lead_id: leadId, user_id: session.user.id,
    tipo: "generate_post", conteudo, modelo: gen.modelo ?? null,
  }).select("id,tipo,modelo,created_at").single();

  return NextResponse.json({
    images,
    caption: postData.caption ?? "",
    hashtags: postData.hashtags ?? "",
    output: output ?? undefined,
  }, { headers: { "Cache-Control": "no-store" } });
}
