import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { BillingError, reserveCredits, startJob } from "@/lib/social/jobs";
import { runPostsJob } from "@/lib/social/pipeline";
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
  planItemId: z.string().uuid().optional(),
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
});

async function photoToDataUrl(url: string): Promise<string | null> {
  if (url.startsWith("data:")) return url;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    const ct = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!res.ok || !ct.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 8 * 1024 * 1024) return null;
    return `data:${ct};base64,${Buffer.from(buf).toString("base64")}`;
  } catch { return null; }
}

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

  // Custo por post gerado (amostras = 2 posts → 2x a ação).
  const requestRef = crypto.randomUUID();
  try {
    for (let i = 0; i < parsed.data.count; i++) {
      await reserveCredits(admin, {
        userId: session.user.id, action: "social_post",
        businessRef: workspaceId, requestRef: `${requestRef}:${i}`,
      });
    }
  } catch (e) {
    if (e instanceof BillingError) {
      for (let i = 0; i < parsed.data.count; i++) {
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
      count: parsed.data.count, slides: parsed.data.slides,
      prompt: parsed.data.prompt, planItemId: parsed.data.planItemId,
      refCount: parsed.data.count,
    },
    requestRef, run: runPostsJob,
  });
  if ("error" in started) {
    for (let i = 0; i < parsed.data.count; i++) {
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
  const { data: post } = await admin.from("social_posts").select("id,formato")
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
  await admin.from("social_posts").update({ spec, images, status: "revisao" }).eq("id", post.id);
  return NextResponse.json({ images }, { headers: { "Cache-Control": "no-store" } });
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
  const { error } = await admin.from("social_posts").update({
    ...(parsed.data.status ? { status: parsed.data.status } : {}),
    ...(parsed.data.caption !== undefined ? { caption: parsed.data.caption } : {}),
    ...(parsed.data.data_planejada ? { data_planejada: parsed.data.data_planejada } : {}),
  }).eq("id", parsed.data.id).eq("user_id", session.user.id);
  if (error) return NextResponse.json({ error: "Post não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
