import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { discoverBrandLogo, getWorkspaceLogo, tryRemoveBackground, ingestManualLogo } from "@/lib/social/logo";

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

// ── ZIP store-only (sem dependência) — baixa o conjunto de versões ────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Buffer) {
  let c = 0xffffffff;
  for (const byte of b) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zipStore(files: { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const crc = crc32(f.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8 flag
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(f.data.length, 18);
    lh.writeUInt32LE(f.data.length, 22); lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, f.data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(f.data.length, 20); ch.writeUInt32LE(f.data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    central.push(Buffer.concat([ch, name]));
    off += 30 + name.length + f.data.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, eocd]);
}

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
    return NextResponse.json({ logo }, { headers: { "Cache-Control": "no-store" } });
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
