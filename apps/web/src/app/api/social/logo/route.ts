import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { discoverBrandLogo, getWorkspaceLogo, tryRemoveBackground } from "@/lib/social/logo";

// Logotipo da marca — discovery automático, aprovação, upload manual,
// remoção de fundo (chroma simples) e restauração do original.

const postSchema = z.object({
  workspaceId: z.string().uuid(),
  action: z.enum(["discover", "approve", "reject", "upload", "select",
    "remove_bg", "restore", "protect"]).default("discover"),
  url: z.string().url().max(2000).optional(),     // upload manual / candidata
  protegida: z.boolean().optional(),               // proteger contra IA
});

const getRec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const ws = request.nextUrl.searchParams.get("workspaceId");
  if (!ws) return NextResponse.json({ error: "workspaceId ausente." }, { status: 400 });
  const logo = await getWorkspaceLogo(createSupabaseAdminClient(), ws);
  return NextResponse.json({ logo }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }
  const { workspaceId, action } = parsed.data;
  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("social_workspaces")
    .select("id,user_id,nome,instagram,lead_id")
    .eq("id", workspaceId).eq("user_id", session.user.id).maybeSingle();
  if (!ws) return NextResponse.json({ error: "Espaço não encontrado." }, { status: 404 });

  // Ações sobre a logo ativa.
  const active = ["approve", "reject", "remove_bg", "restore", "protect"].includes(action)
    ? await getWorkspaceLogo(admin, ws.id) : null;

  if (action === "discover") {
    const { data: lead } = ws.lead_id
      ? await admin.from("leads").select("site,instagram,nome").eq("id", ws.lead_id).maybeSingle()
      : { data: null };
    const logo = await discoverBrandLogo({
      workspaceId: ws.id, userId: ws.user_id,
      instagram: (ws.instagram as string) ?? (lead?.instagram as string) ?? null,
      site: (lead?.site as string) ?? null,
      nome: (ws.nome as string) ?? (lead?.nome as string) ?? "marca",
    }).catch((e) => { console.error("[logo] discover:", e); return null; });
    if (!logo) {
      return NextResponse.json({
        logo: null,
        error: "Não encontramos um logotipo confiável para este estabelecimento.",
      }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ logo }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "upload" || action === "select") {
    if (!parsed.data.url) return NextResponse.json({ error: "URL ausente." }, { status: 400 });
    // Registra a imagem escolhida/enviada como a logo ativa (substitui a atual).
    const { data: prev } = await admin.from("social_assets").select("id,meta")
      .eq("workspace_id", ws.id).eq("tipo", "logo");
    for (const p of prev ?? []) {
      const m = getRec(p.meta) ? p.meta : {};
      if (["pendente", "aprovada"].includes(String(m.status))) {
        await admin.from("social_assets").update({ meta: { ...m, status: "substituida" } }).eq("id", p.id);
      }
    }
    const { data: asset, error } = await admin.from("social_assets").insert({
      workspace_id: ws.id, user_id: ws.user_id, url: parsed.data.url,
      tipo: "logo", origem: action === "upload" ? "upload" : "instagram",
      finalidade: "logo", permite_ia: false,
      nome: `Logotipo — ${String(ws.nome).slice(0, 60)}`,
      meta: { status: "aprovada", protegida: true, origem: action, url_original: parsed.data.url,
        coletado_em: new Date().toISOString(), historico: [action === "upload" ? "enviada pelo usuário" : "selecionada entre as candidatas"] },
    }).select("id").single();
    if (error || !asset) return NextResponse.json({ error: "Falha ao salvar a logo." }, { status: 500 });
    return NextResponse.json({ logo: await getWorkspaceLogo(admin, ws.id) }, { headers: { "Cache-Control": "no-store" } });
  }

  if (!active) return NextResponse.json({ error: "Nenhuma logo ativa neste espaço." }, { status: 404 });
  const meta = getRec(active.meta) ? active.meta : {};
  const hist = () => [...(Array.isArray(meta.historico) ? meta.historico : [])];

  if (action === "approve" || action === "reject") {
    const status = action === "approve" ? "aprovada" : "rejeitada";
    await admin.from("social_assets").update({
      meta: { ...meta, status, historico: [...hist(), status === "aprovada" ? "aprovada pelo usuário" : "rejeitada pelo usuário"] },
    }).eq("id", active.id);
    return NextResponse.json({ logo: status === "aprovada" ? await getWorkspaceLogo(admin, ws.id) : null },
      { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "protect") {
    const protegida = parsed.data.protegida !== false;
    await admin.from("social_assets").update({
      permite_ia: !protegida,
      meta: { ...meta, protegida, historico: [...hist(), protegida ? "proteção contra IA ativada" : "modificação por IA liberada"] },
    }).eq("id", active.id);
    return NextResponse.json({ logo: await getWorkspaceLogo(admin, ws.id) }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "restore") {
    const orig = typeof meta.url_original === "string" ? meta.url_original : null;
    if (!orig) return NextResponse.json({ error: "Não há original registrado." }, { status: 400 });
    await admin.from("social_assets").update({
      url: orig, meta: { ...meta, fundo: "original", historico: [...hist(), "restaurada a versão original"] },
    }).eq("id", active.id);
    return NextResponse.json({ logo: await getWorkspaceLogo(admin, ws.id) }, { headers: { "Cache-Control": "no-store" } });
  }

  // remove_bg
  const r = await tryRemoveBackground(admin, active.id, ws.user_id);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 422 });
  return NextResponse.json({ logo: await getWorkspaceLogo(admin, ws.id) }, { headers: { "Cache-Control": "no-store" } });
}
