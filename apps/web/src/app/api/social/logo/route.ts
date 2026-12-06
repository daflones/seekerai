import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { discoverBrandLogo, getWorkspaceLogo, tryRemoveBackground, ingestManualLogo } from "@/lib/social/logo";
import { zipStore } from "@/lib/zip-store";

// Logotipo da marca — discovery automático, aprovação, upload manual,
// extração adaptativa (Logo Engine V2) e restauração do original.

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
  if (!request.nextUrl.searchParams.get("zip")) {
    return NextResponse.json({ logo }, { headers: { "Cache-Control": "no-store" } });
  }
  // Baixa o conjunto: original + transparente + variantes existentes.
  if (!logo) return NextResponse.json({ error: "Sem logotipo." }, { status: 404 });
  const meta = getRec(logo.meta) ? logo.meta : {};
  const v2 = getRec(meta.logo_v2) ? meta.logo_v2 : {};
  const vars = getRec(v2.variantes) ? v2.variantes : {};
  const vurl = (v: unknown) => getRec(v) ? (typeof v.url === "string" ? v.url : null) : (typeof v === "string" ? v : null);
  const files: { name: string; url: string }[] = [
    { name: "logo-original.png", url: (meta.url_original as string) ?? logo.url },
    { name: "logo-transparente.png", url: vurl(vars.transparente) ?? logo.url },
    { name: "logo-branca.png", url: vurl(vars.branca) },
    { name: "logo-preta.png", url: vurl(vars.preta) },
  ].filter((f): f is { name: string; url: string } => Boolean(f.url));
  const out: { name: string; data: Buffer }[] = [];
  for (const f of files) {
    const res = await fetch(f.url, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (res?.ok) out.push({ name: f.name, data: Buffer.from(await res.arrayBuffer()) });
  }
  if (!out.length) return NextResponse.json({ error: "Falha ao montar o pacote." }, { status: 500 });
  const zip = zipStore(out);
  return new NextResponse(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="logotipo-${ws.slice(0, 8)}.zip"`,
      "Cache-Control": "no-store",
    },
  });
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
    // A logo recém-descoberta passa automaticamente pela restauração
    // generativa V3 (uma chamada — pendente de aprovação, oficial anterior
    // preservada). Falha na generativa mantém o recorte determinístico —
    // e o motivo é surfado para o usuário (nunca engolido).
    const nova = await getWorkspaceLogo(admin, ws.id);
    let restauracao: string | null = null;
    if (nova) {
      const rr = await tryRemoveBackground(admin, nova.id, ws.user_id)
        .catch((e) => ({ error: e instanceof Error ? e.message : "falha na restauração" }));
      if ("error" in rr) {
        restauracao = rr.error;
        console.error("[logo] restauração V3 pós-discover falhou:", rr.error);
      }
    }
    return NextResponse.json(
      { logo: await getWorkspaceLogo(admin, ws.id), ...(restauracao ? { restauracao } : {}) },
      { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "upload" || action === "select") {
    if (!parsed.data.url) return NextResponse.json({ error: "URL ausente." }, { status: 400 });
    // Logo Engine V2: upload manual e seleção de candidata passam pelo
    // pipeline completo (extração adaptativa + variantes + QC) — nada
    // entra cru. Manual tem prioridade oficial (aprovada direto).
    const res = await fetch(parsed.data.url, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (!res?.ok) return NextResponse.json({ error: "Não consegui baixar a imagem." }, { status: 422 });
    const raw = Buffer.from(await res.arrayBuffer());
    if (raw.length < 200) return NextResponse.json({ error: "Imagem inválida." }, { status: 422 });
    const r = await ingestManualLogo({
      workspaceId: ws.id, userId: ws.user_id, raw,
      nome: String(ws.nome).slice(0, 60),
      origem: action === "upload" ? "upload manual" : "candidata selecionada",
      origem_url: parsed.data.url,
    });
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 422 });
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
    // §5 — prioriza a OFICIAL ANTERIOR (logo aprovada antes de uma
    // restauração por IA); senão, volta ao arquivo original preservado.
    const prev = getRec(meta.oficial_anterior) && typeof meta.oficial_anterior.url === "string"
      ? meta.oficial_anterior : null;
    const orig = prev?.url ?? (typeof meta.url_original === "string" ? meta.url_original : null);
    if (!orig) return NextResponse.json({ error: "Não há original registrado." }, { status: 400 });
    await admin.from("social_assets").update({
      url: orig as string,
      meta: {
        ...meta,
        status: prev && typeof prev.status === "string" ? prev.status : meta.status,
        fundo: prev ? meta.fundo : "original",
        logo_v2: getRec(prev?.logo_v2) ? prev!.logo_v2 : meta.logo_v2,
        reconstruida_ia: false,
        historico: [...hist(), prev ? "restaurada a versão oficial anterior" : "restaurada a versão original"],
      },
    }).eq("id", active.id);
    return NextResponse.json({ logo: await getWorkspaceLogo(admin, ws.id) }, { headers: { "Cache-Control": "no-store" } });
  }

  // remove_bg
  const r = await tryRemoveBackground(admin, active.id, ws.user_id);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 422 });
  return NextResponse.json({ logo: await getWorkspaceLogo(admin, ws.id) }, { headers: { "Cache-Control": "no-store" } });
}
