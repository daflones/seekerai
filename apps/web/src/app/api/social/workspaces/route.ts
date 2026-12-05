import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { igHandle } from "@/lib/social/instagram";

// Workspaces do Social Studio: um espaço por marca (vinculado a um lead
// ou criado manual). "Contratou" marca o cliente e o lead como ganho.

const createSchema = z.object({
  leadId: z.string().uuid().optional(),
  nome: z.string().trim().min(2).max(200).optional(),
  instagram: z.string().max(200).optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["prospeccao", "amostras", "proposta", "negociacao",
    "contratado", "pausado", "encerrado"]).optional(),
  nome: z.string().trim().min(2).max(200).optional(),
  instagram: z.string().max(200).optional(),
  preferencias: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id");
  const admin = createSupabaseAdminClient();
  if (id) {
    const { data: ws } = await admin.from("social_workspaces").select("*")
      .eq("id", id).eq("user_id", session.user.id).maybeSingle();
    if (!ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
    const handle = igHandle(String(ws.instagram ?? ""));
    const [diag, kit, assets, posts, plans, ig] = await Promise.all([
      admin.from("social_diagnostics").select("id,fontes,conteudo,confianca,created_at")
        .eq("workspace_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      admin.from("brand_kits").select("id,versao,status,kit,created_at")
        .eq("workspace_id", id).order("versao", { ascending: false }).limit(5),
      admin.from("social_assets").select("id,url,tipo,origem,finalidade,permite_ia,nome,created_at")
        .eq("workspace_id", id).order("created_at", { ascending: false }).limit(40),
      admin.from("social_posts").select("id,formato,tipo,objetivo,conceito,caption,hashtags,spec,images,qualidade,status,data_planejada,meta,created_at")
        .eq("workspace_id", id).order("created_at", { ascending: false }).limit(30),
      admin.from("social_plan_items").select("id,plan_id,data,tema,pilar,objetivo,formato,status,post_id,ordem,caption,hashtags,conceito,copy")
        .eq("workspace_id", id).order("data", { ascending: true }).limit(120),
      handle
        ? admin.from("ig_cache").select("perfil,media,refs").eq("handle", handle).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    // URLs assinadas do CDN do Instagram expiram em dias — caches antigos
    // (anteriores ao espelhamento em site-assets) guardam links mortos.
    // Servimos apenas URLs permanentes; CDN morto é filtrado e sinalizado
    // (ig_stale) para a UI sugerir nova análise — nunca renderizar <img> quebrada.
    const deadIgCdn = (u: unknown) => typeof u === "string" && /cdninstagram\.com|fbcdn\.net/.test(u);
    const igData = (ig.data ?? null) as {
      perfil?: { foto?: string | null } | null;
      media?: { images?: unknown[] } | null;
    } | null;
    let igStale = false;
    if (igData?.media?.images) {
      const alive = igData.media.images.filter((u) => !deadIgCdn(u));
      igStale = alive.length !== igData.media.images.length;
      igData.media.images = alive;
    }
    if (igData?.perfil?.foto && deadIgCdn(igData.perfil.foto)) {
      igData.perfil.foto = null; igStale = true;
    }
    return NextResponse.json({
      workspace: ws,
      is_admin: session.profile?.role === "admin",
      diagnostic: diag.data ?? null,
      kits: kit.data ?? [],
      assets: assets.data ?? [],
      posts: posts.data ?? [],
      planItems: plans.data ?? [],
      ig: igData ?? null,
      ig_stale: igStale,
    }, { headers: { "Cache-Control": "no-store" } });
  }
  const { data: list } = await admin.from("social_workspaces")
    .select("id,lead_id,nome,instagram,status,created_at")
    .eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(60);
  // Avatar = foto do perfil do Instagram raspado na busca (ig_cache) —
  // o card do espaço já nasce personalizado, sem depender da análise.
  const handles = (list ?? [])
    .map((w) => igHandle(String(w.instagram ?? ""))).filter(Boolean);
  const { data: igs } = handles.length
    ? await admin.from("ig_cache").select("handle,perfil").in("handle", handles)
    : { data: [] as { handle: string; perfil: unknown }[] };
  const fotoBy = new Map((igs ?? []).map((x) => {
    const foto = ((x.perfil as { foto?: string | null } | null)?.foto) ?? null;
    // Mesma regra do detalhe: CDN assinado do IG expira — avatar morto vira
    // monograma em vez de <img> quebrada.
    return [String(x.handle), foto && /cdninstagram\.com|fbcdn\.net/.test(foto) ? null : foto];
  }));
  const workspaces = (list ?? []).map((w) => ({
    ...w,
    avatar: fotoBy.get(igHandle(String(w.instagram ?? ""))) ?? null,
  }));
  return NextResponse.json({ workspaces }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.leadId && !parsed.data.nome)) {
    return NextResponse.json({ error: "Escolha um lead ou informe o nome da marca." }, { status: 400 });
  }
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  const admin = createSupabaseAdminClient();
  let nome = parsed.data.nome?.trim() ?? "";
  let instagram = igHandle(parsed.data.instagram);
  const leadId = parsed.data.leadId ?? null;
  if (leadId) {
    const { data: lead } = await admin.from("leads").select("id,nome,instagram,dados")
      .eq("id", leadId).eq("user_id", session.user.id).maybeSingle();
    if (!lead) {
      return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
    }
    nome = nome || String(lead.nome);
    instagram = instagram || igHandle(String(lead.instagram ?? ""));
  }
  let id: string | null = null;
  if (leadId) {
    const { data: ws, error } = await admin.from("social_workspaces").upsert({
      user_id: session.user.id, lead_id: leadId, nome, instagram: instagram || null,
    }, { onConflict: "user_id,lead_id" }).select("id").single();
    if (error || !ws) {
      return NextResponse.json({ error: "Não foi possível criar o espaço." }, { status: 500 });
    }
    id = ws.id;
  } else {
    // Marca manual: reaproveita espaço existente com o mesmo nome.
    const { data: existing } = await admin.from("social_workspaces").select("id")
      .eq("user_id", session.user.id).is("lead_id", null).eq("nome", nome)
      .limit(1).maybeSingle();
    if (existing) {
      id = existing.id;
      await admin.from("social_workspaces")
        .update({ instagram: instagram || null }).eq("id", id);
    } else {
      const { data: manual, error } = await admin.from("social_workspaces").insert({
        user_id: session.user.id, lead_id: null, nome, instagram: instagram || null,
      }).select("id").single();
      if (error || !manual) {
        return NextResponse.json({ error: "Não foi possível criar o espaço." }, { status: 500 });
      }
      id = manual.id;
    }
  }
  return NextResponse.json({ workspaceId: id }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { id, preferencias, ...rest } = parsed.data;
  const patch: Record<string, unknown> = { ...rest };
  if (rest.instagram !== undefined) patch.instagram = igHandle(rest.instagram) || null;
  const admin = createSupabaseAdminClient();
  // preferencias = merge atômico de chaves (não substitui o objeto
  // inteiro) — evita que um PATCH concorrente feito sobre estado velho
  // apague chaves gravadas por outro.
  if (preferencias) {
    const { data: cur } = await admin.from("social_workspaces")
      .select("preferencias").eq("id", id).eq("user_id", session.user.id).maybeSingle();
    patch.preferencias = {
      ...((cur?.preferencias && typeof cur.preferencias === "object" ? cur.preferencias : {}) as Record<string, unknown>),
      ...preferencias,
    };
  }
  const { data: ws, error } = await admin.from("social_workspaces")
    .update(patch).eq("id", id).eq("user_id", session.user.id)
    .select("id,lead_id,status").single();
  if (error || !ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });
  // "Cliente contratou social media": o lead vira 'ganho' no CRM.
  if (rest.status === "contratado" && ws.lead_id) {
    await admin.from("leads").update({ status: "ganho" })
      .eq("id", ws.lead_id).eq("user_id", session.user.id);
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
