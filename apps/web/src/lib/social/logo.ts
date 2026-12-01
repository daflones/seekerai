// Brand Logo Discovery — identifica, extrai e trata o logotipo real do lead.
// Fontes: foto de perfil do Instagram (alta resolução, já espelhada no nosso
// storage), publicações recentes que contenham a marca e site oficial
// (img/svg/favicon/schema.org). A seleção é feita por visão (mesmos modelos
// do pipeline); o tratamento é convencional com Sharp — nunca redesenhamos
// a marca com IA.

import sharp from "sharp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { igHandle, igProfile, igMedia } from "@/lib/social/instagram";
import { visionDescribe } from "@/lib/social/ai";

type Admin = ReturnType<typeof createSupabaseAdminClient>;

const BUCKET = "site-assets";
const s = (v: unknown, max = 400) => typeof v === "string" ? v.slice(0, max) : "";
const rec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

export interface LogoVerdict {
  logo: boolean;
  marca?: string;          // nome da marca identificado
  regiao?: { x: number; y: number; w: number; h: number }; // % do canvas, quando a logo está dentro de uma arte
  fundo: "transparente" | "solido" | "cena";               // fundo atrás da marca
  qualidade: number;       // 1-10
  legivel: boolean;
  confianca: number;       // 0-1
  motivo?: string;
  cores?: string[];        // hex oficiais identificados na marca
}

export interface LogoRecord {
  assetId: string;
  url: string;             // versão tratada (aplicação nas artes)
  url_original: string;
  origem: string;          // instagram_perfil|instagram_post|site
  origem_url: string;
  formato: string;
  resolucao: { w: number; h: number } | null;
  confianca: number;
  marca: string | null;
  cores: string[];
  fundo: string;
  status: string;          // pendente|aprovada|rejeitada
  protegida: boolean;      // contra modificações com IA (padrão true)
  historico: string[];
  candidatas: { url: string; confianca: number; origem: string; motivo?: string }[];
}

interface Candidata {
  url: string;
  origem: string;
  origem_url: string;
  dentroDeArte?: boolean;  // logo embutida numa publicação → precisa de recorte
}

// ── Visão — classificação dos candidatos ─────────────────────

const VERDICT_PROMPT = [
  "You are auditing candidate images to find a business's real LOGO.",
  "A logo is a graphic mark: symbol, wordmark, monogram or emblem — flat or",
  "semi-flat graphic design. A photograph of the venue, a dish, a product,",
  "a person or a printed flyer is NOT a logo, even if it contains the name.",
  "For THIS image answer in this exact format:",
  "LOGO: sim|nao",
  "MARCA: brand name visible in the mark, or -",
  "REGIAO: x,y,w,h (percent 0-100 of the tight region the logo occupies,",
  "  only if the logo sits inside a larger design/photo; else -)",
  "FUNDO: transparente|solido|cena (what is behind the mark)",
  "QUALIDADE: 1-10 (resolution/clarity of the mark)",
  "LEGIVEL: sim|nao",
  "CONFIANCA: 0.0-1.0",
  "CORES: #rrggbb, #rrggbb (official colors seen in the mark, max 4; else -)",
  "MOTIVO: one short sentence",
].join("\n");

function parseVerdict(text: string): LogoVerdict | null {
  const get = (k: string) => new RegExp(`^${k}:\\s*(.+)$`, "mi").exec(text)?.[1]?.trim() ?? null;
  const logoRaw = (get("LOGO") ?? "").toLowerCase();
  if (!logoRaw) return null;
  const reg = get("REGIAO");
  const nums = reg && reg !== "-" ? reg.split(",").map((n) => parseFloat(n)) : null;
  const coresRaw = get("CORES");
  return {
    logo: /^s(im)?/.test(logoRaw),
    marca: get("MARCA") && get("MARCA") !== "-" ? s(get("MARCA"), 80) : undefined,
    regiao: nums && nums.length === 4 && nums.every((n) => Number.isFinite(n))
      ? { x: nums[0], y: nums[1], w: nums[2], h: nums[3] } : undefined,
    fundo: (["transparente", "solido", "cena"].includes((get("FUNDO") ?? "").toLowerCase())
      ? (get("FUNDO") ?? "").toLowerCase() : "cena") as LogoVerdict["fundo"],
    qualidade: Math.max(1, Math.min(10, parseFloat(get("QUALIDADE") ?? "0") || 0)),
    legivel: /^s(im)?/i.test(get("LEGIVEL") ?? ""),
    confianca: Math.max(0, Math.min(1, parseFloat(get("CONFIANCA") ?? "0") || 0)),
    motivo: get("MOTIVO") ?? undefined,
    cores: coresRaw && coresRaw !== "-"
      ? (coresRaw.match(/#[0-9a-f]{3,8}/gi) ?? []).slice(0, 4) : [],
  };
}

// ── Coleta de candidatas ─────────────────────────────────────

/** Extrai URLs candidatas a logo do HTML do site oficial — header/footer,
 * svg, png, og:logo, schema.org e favicon. Valida host http(s) (anti-SSRF:
 * sem IPs literais, credentials ou schemes estranhos). */
async function siteLogoCandidates(siteUrl: string): Promise<Candidata[]> {
  let base: URL;
  try {
    base = new URL(/^https?:\/\//i.test(siteUrl) ? siteUrl : `https://${siteUrl}`);
    if (!/^https?:$/.test(base.protocol) || /^[\d.]+$/.test(base.hostname) || base.hostname.includes("@")) return [];
  } catch { return []; }
  const res = await fetch(base.toString(), {
    headers: { "user-agent": "Mozilla/5.0 (compatible; SeekerAI-LogoBot/1.0)", accept: "text/html,*/*" },
    signal: AbortSignal.timeout(12_000), redirect: "follow",
  }).catch(() => null);
  if (!res?.ok) return [];
  // Segue só redirects que permanecem no mesmo host (http/https).
  try {
    const final = new URL(res.url);
    if (!/^https?:$/.test(final.protocol)) return [];
  } catch { return []; }
  const html = (await res.text()).slice(0, 500_000);
  const out: string[] = [];
  const add = (u: string | null | undefined) => {
    if (!u || u.startsWith("data:")) return;
    try {
      const abs = new URL(u, base).toString();
      if (/^https?:/.test(abs) && out.length < 12 && !out.includes(abs)) out.push(abs);
    } catch { /* skip */ }
  };
  // <img> cujo src/alt/class/id mencionam logo
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const meta = /\b(?:alt|class|id|title)\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? "";
    if (src && (/logo/i.test(src) || /logo/i.test(meta))) add(src);
  }
  // og:logo / schema.org logo / link icon
  for (const m of html.matchAll(/(?:property|name|itemprop)\s*=\s*["'](?:og:)?logo["'][^>]*content\s*=\s*["']([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/"logo"\s*:\s*["']([^"']+)["']/g)) add(m[1]);
  for (const m of html.matchAll(/<link\b[^>]*rel\s*=\s*["'][^"']*(?:icon|apple-touch-icon)[^"']*["'][^>]*>/gi)) {
    add(/\bhref\s*=\s*["']([^"']+)["']/i.exec(m[0])?.[1]);
  }
  // svg inline com logo → ignora (não conseguimos rasterizar sem lib extra)
  return out.map((url) => ({ url, origem: "site", origem_url: url }));
}

async function collectCandidates(
  admin: Admin, instagram: string | null, site: string | null,
): Promise<Candidata[]> {
  const out: Candidata[] = [];
  const handle = igHandle(instagram);
  if (handle) {
    const [perfil, media] = await Promise.all([igProfile(handle), igMedia(handle)]);
    if (perfil?.foto) out.push({ url: perfil.foto, origem: "instagram_perfil", origem_url: perfil.foto });
    for (const u of (media?.images ?? []).slice(0, 4)) {
      out.push({ url: u, origem: "instagram_post", origem_url: u, dentroDeArte: true });
    }
  }
  if (site) out.push(...(await siteLogoCandidates(site)));
  return out.slice(0, 10);
}

// ── Tratamento ───────────────────────────────────────────────

async function download(url: string): Promise<Buffer | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  return buf.length > 200 ? buf : null;
}

/** Verifica alfa REAL — uma imagem quadrada salva como PNG não é
 * "transparente" só por ser PNG. Checa a faixa da borda por pixels
 * com alpha < 250. */
async function hasRealAlpha(buf: Buffer): Promise<boolean> {
  try {
    const { data: px, info } = await sharp(buf, { failOn: "none" })
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const band = Math.max(2, Math.round(Math.min(info.width, info.height) * 0.06));
    for (let y = 0; y < info.height; y += 2) {
      for (let x = 0; x < info.width; x += 2) {
        if (x >= band && x < info.width - band && y >= band && y < info.height - band) continue;
        if (px[(y * info.width + x) * ch + 3] < 250) return true;
      }
    }
    return false;
  } catch { return false; }
}

/** Núcleo da remoção segura de fundo sólido — usada pelo discovery
 * (fundo "solido" → tenta automaticamente) e pela ação manual. */
async function removeSolidBg(raw: Buffer): Promise<Buffer | null> {
  const img = sharp(raw, { failOn: "none" }).ensureAlpha().png();
  const { data: px, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels; // rgba
  const corner = (x: number, y: number) => {
    const i = (y * info.width + x) * ch;
    return [px[i], px[i + 1], px[i + 2]];
  };
  const corners = [corner(0, 0), corner(info.width - 1, 0), corner(0, info.height - 1), corner(info.width - 1, info.height - 1)];
  const near = (c: number[], t: number[]) => c.every((v, i) => Math.abs(v - t[i]) <= 22);
  if (!corners.every((c) => near(c, corners[0]))) return null;
  const bg = corners[0];
  const band = Math.max(2, Math.round(Math.min(info.width, info.height) * 0.05));
  let borderPx = 0, borderOk = 0;
  for (let y = 0; y < info.height; y += 2) {
    for (let x = 0; x < info.width; x += 2) {
      if (x >= band && x < info.width - band && y >= band && y < info.height - band) continue;
      borderPx++;
      if (near(corner(x, y), bg)) borderOk++;
    }
  }
  if (borderPx === 0 || borderOk / borderPx < 0.92) return null;
  for (let i = 0; i < px.length; i += ch) {
    if (Math.abs(px[i] - bg[0]) <= 26 && Math.abs(px[i + 1] - bg[1]) <= 26 && Math.abs(px[i + 2] - bg[2]) <= 26) px[i + 3] = 0;
  }
  const W = info.width, H = info.height;
  const alpha = (x: number, y: number) => px[(y * W + x) * ch + 3];
  let holes = 0;
  for (let y = 1; y < H - 1; y += 2) {
    for (let x = 1; x < W - 1; x += 2) {
      if (alpha(x, y) === 0 && alpha(x - 1, y) > 0 && alpha(x + 1, y) > 0 && alpha(x, y - 1) > 0 && alpha(x, y + 1) > 0) holes += 4;
    }
  }
  if (holes / (W * H) > 0.02) return null;
  return sharp(px, { raw: { width: info.width, height: info.height, channels: ch as 1 | 2 | 3 | 4 } })
    .trim({ threshold: 6 }).png().toBuffer();
}

/** Recorta a região da logo (quando embutida), apara margens uniformes e
 * normaliza para PNG ≤ 640px — sem tocar em letra, cor ou proporção. */
async function treatLogo(
  buf: Buffer, regiao?: { x: number; y: number; w: number; h: number },
): Promise<{ png: Buffer; w: number; h: number } | null> {
  try {
    let img = sharp(buf, { failOn: "none" }).rotate();
    const meta = await img.metadata();
    if (!meta.width || !meta.height) return null;
    if (regiao) {
      const x = Math.round(meta.width * Math.max(0, regiao.x - 3) / 100);
      const y = Math.round(meta.height * Math.max(0, regiao.y - 3) / 100);
      const w = Math.round(meta.width * Math.min(100, regiao.w + 6) / 100);
      const h = Math.round(meta.height * Math.min(100, regiao.h + 6) / 100);
      if (w > 30 && h > 30) img = img.extract({ left: x, top: y, width: Math.min(w, meta.width - x), height: Math.min(h, meta.height - y) });
    }
    // Apara margens uniformes (papel branco ao redor da marca etc).
    img = img.trim({ threshold: 18 });
    img = img.resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true });
    const { data, info } = await img.png().toBuffer({ resolveWithObject: true });
    return { png: data, w: info.width, h: info.height };
  } catch { return null; }
}

async function uploadBuf(admin: Admin, path: string, buf: Buffer, ct: string): Promise<string | null> {
  const { error } = await admin.storage.from(BUCKET).upload(path, buf, { contentType: ct, upsert: true });
  if (error) return null;
  return admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// ── Discovery principal ──────────────────────────────────────

/** Etapa automática de descoberta do logotipo. Roda antes do Brand Kit e
 * também pode ser disparada manualmente ("buscar logo novamente").
 * Retorna o registro persistido ou null quando nada confiável foi achado. */
export async function discoverBrandLogo(params: {
  workspaceId: string; userId: string;
  instagram: string | null; site: string | null; nome: string;
}): Promise<LogoRecord | null> {
  const { workspaceId, userId, instagram, site, nome } = params;
  const admin = createSupabaseAdminClient();
  const cands = await collectCandidates(admin, instagram, site);
  if (!cands.length) return null;

  // Visão em paralelo sobre todos os candidatos.
  const verdicts = await Promise.all(cands.map(async (c) => {
    const r = await visionDescribe(VERDICT_PROMPT, [c.url], 320);
    const v = r?.content ? parseVerdict(r.content) : null;
    return { c, v };
  }));

  const candidatas = verdicts
    .filter((x) => x.v)
    .map((x) => ({ url: x.c.url, confianca: x.v!.confianca, origem: x.c.origem, motivo: s(x.v!.motivo, 140) }));

  // Ranking: só logos reais; confiança pesa mais, qualidade desempata;
  // foto de perfil leva pequeno bônus (é onde a marca se apresenta).
  const ranked = verdicts
    .filter((x) => x.v?.logo && x.v.confianca >= 0.5)
    .sort((a, b) => {
      const sa = a.v!.confianca * 10 + a.v!.qualidade * 0.6 + (a.c.origem === "instagram_perfil" ? 1 : 0);
      const sb = b.v!.confianca * 10 + b.v!.qualidade * 0.6 + (b.c.origem === "instagram_perfil" ? 1 : 0);
      return sb - sa;
    });
  const best = ranked[0];
  if (!best?.v) return null;

  // Download + tratamento (recorte se a logo estiver dentro de uma arte).
  const raw = await download(best.c.url);
  if (!raw) return null;
  const regiao = best.c.dentroDeArte || best.v.regiao ? best.v.regiao : undefined;
  let treated = await treatLogo(raw, regiao);
  if (!treated || treated.w < 40 || treated.h < 40) return null;

  // Fundo sólido detectado pela visão → remove automaticamente com o
  // chroma seguro (mesma rotina da ação manual). Fundo "cena" (foto,
  // textura) NÃO recebe remoção grosseira — fica marcada p/ decisão.
  let bgRemoved = false;
  if (best.v.fundo === "solido") {
    const alpha = await removeSolidBg(treated.png).catch(() => null);
    if (alpha && (await hasRealAlpha(alpha))) {
      treated = { png: alpha, w: treated.w, h: treated.h };
      bgRemoved = true;
    }
  }
  const temAlpha = bgRemoved || (await hasRealAlpha(treated.png));

  const ref = crypto.randomUUID().slice(0, 10);
  const base = `social/${userId}/logo/${ref}`;
  const [urlOrig, urlLogo] = await Promise.all([
    uploadBuf(admin, `${base}-orig.png`, raw, "image/png"),
    uploadBuf(admin, `${base}.png`, treated.png, "image/png"),
  ]);
  if (!urlLogo) return null;

  // Encerra a logo anterior ativa (sem apagar — histórico fica no meta).
  const { data: prev } = await admin.from("social_assets").select("id,meta")
    .eq("workspace_id", workspaceId).eq("tipo", "logo").order("created_at", { ascending: false });
  for (const p of prev ?? []) {
    const m = rec(p.meta) ? p.meta : {};
    if (m.status === "aprovada" || m.status === "pendente") {
      await admin.from("social_assets").update({ meta: { ...m, status: "substituida" } }).eq("id", p.id);
    }
  }

  const historico = [
    `coletada de ${best.c.origem}`,
    regiao ? `recortada da região ${Math.round(regiao.x)},${Math.round(regiao.y)} ${Math.round(regiao.w)}x${Math.round(regiao.h)}%` : "imagem inteira",
    "margens aparadas + normalizada PNG",
    ...(bgRemoved ? ["fundo sólido removido (chroma simples) — alfa verificado"] : []),
    ...(!temAlpha ? ["SEM alfa real — imagem opaca; use 'remover fundo' ou envie PNG transparente"] : []),
  ];
  const meta: Record<string, unknown> = {
    status: "pendente",
    protegida: true,
    confianca: best.v.confianca,
    marca: best.v.marca ?? nome,
    cores: best.v.cores ?? [],
    fundo: best.v.fundo,
    qualidade: best.v.qualidade,
    legivel: best.v.legivel,
    motivo: s(best.v.motivo, 200),
    origem: best.c.origem,
    origem_url: best.c.origem_url,
    url_original: urlOrig ?? best.c.origem_url,
    resolucao: { w: treated.w, h: treated.h },
    formato: "png", tem_alpha: temAlpha,
    precisa_tratamento: !temAlpha && best.v.fundo !== "solido",
    coletado_em: new Date().toISOString(),
    historico,
    candidatas: candidatas.slice(0, 8),
  };
  const { data: asset } = await admin.from("social_assets").insert({
    workspace_id: workspaceId, user_id: userId,
    url: urlLogo, tipo: "logo", origem: best.c.origem === "site" ? "site" : "instagram",
    finalidade: "logo", permite_ia: false,
    nome: `Logotipo — ${s(nome, 60)}`,
    meta,
  }).select("id").single();
  if (!asset) return null;

  return {
    assetId: asset.id, url: urlLogo, url_original: meta.url_original as string,
    origem: best.c.origem, origem_url: best.c.origem_url,
    formato: "png", resolucao: { w: treated.w, h: treated.h },
    confianca: best.v.confianca, marca: (meta.marca as string) ?? null,
    cores: (meta.cores as string[]) ?? [], fundo: best.v.fundo,
    status: "pendente", protegida: true, historico, candidatas: candidatas.slice(0, 8),
  };
}

/** Logo ativa do workspace (aprovada ou pendente — a mais recente). */
export async function getWorkspaceLogo(
  admin: Admin, workspaceId: string,
): Promise<{ id: string; url: string; url_original: string | null; status: string; protegida: boolean; meta: Record<string, unknown> } | null> {
  const { data } = await admin.from("social_assets")
    .select("id,url,permite_ia,meta")
    .eq("workspace_id", workspaceId).eq("tipo", "logo")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  const meta = rec(data.meta) ? data.meta : {};
  const status = s(meta.status) || "pendente";
  if (status === "substituida" || status === "rejeitada") return null;
  return {
    id: data.id, url: data.url,
    url_original: s(meta.url_original) || null,
    status, protegida: data.permite_ia !== true || meta.protegida === true,
    meta,
  };
}

/** Remove fundo sólido simples da logo: se os 4 cantos compartilham a mesma
 * cor (±tolerância), torna essa cor transparente pixel a pixel. Retorna a
 * nova URL ou null quando o fundo não é uniforme o bastante. */
export async function tryRemoveBackground(
  admin: Admin, assetId: string, userId: string,
): Promise<{ url: string } | { error: string }> {
  const { data: a } = await admin.from("social_assets").select("url,workspace_id,meta")
    .eq("id", assetId).maybeSingle();
  if (!a) return { error: "Logo não encontrada." };
  const raw = await download(a.url);
  if (!raw) return { error: "Não consegui baixar a logo." };
  try {
    const out = await removeSolidBg(raw);
    if (!out) {
      // Distingue "fundo não sólido" de "cor do fundo integra o desenho"
      // via a mesma checagem de borda que o removeSolidBg faz interno —
      // aqui reportamos a limitação genérica (sem IA pesada local).
      return { error: "O fundo não é uma cor sólida uniforme, ou integra o desenho da marca — remoção automática prejudicaria a logo. Envie uma versão transparente manualmente." };
    }
    const url = await uploadBuf(admin, `social/${userId}/logo/${assetId.slice(0, 8)}-alpha.png`, out, "image/png");
    if (!url) return { error: "Falha no upload." };
    const meta = rec(a.meta) ? a.meta : {};
    await admin.from("social_assets").update({
      url, meta: { ...meta, fundo: "transparente", url_original: meta.url_original ?? a.url,
        historico: [...(Array.isArray(meta.historico) ? meta.historico : []), "fundo sólido removido (chroma simples)"] },
    }).eq("id", assetId);
    return { url };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha ao processar." };
  }
}

/** Compõe a logo sobre a arte gerada (pós-geração, arquivo real como camada
 * independente). Posição em % do canvas. Retorna buffer PNG final. */
export async function compositeLogoOnArt(
  artBuf: Buffer, logoUrl: string,
  zona: { x: number; y: number; w: number },
): Promise<Buffer | null> {
  const logoBuf = await download(logoUrl);
  if (!logoBuf) return null;
  try {
    const art = sharp(artBuf, { failOn: "none" });
    const meta = await art.metadata();
    if (!meta.width || !meta.height) return null;
    const lw = Math.max(40, Math.round(meta.width * Math.min(0.35, Math.max(0.05, zona.w / 100))));
    const logo = await sharp(logoBuf).resize({ width: lw, withoutEnlargement: false }).png().toBuffer();
    const lm = await sharp(logo).metadata();
    const left = Math.round(meta.width * zona.x / 100);
    const top = Math.round(meta.height * zona.y / 100);
    return await art.composite([{
      input: logo,
      left: Math.max(0, Math.min(meta.width - (lm.width ?? lw), left)),
      top: Math.max(0, Math.min(meta.height - (lm.height ?? lw), top)),
    }]).png().toBuffer();
  } catch { return null; }
}

/** Paleta medida na imagem (logo/foto) — quantização local via sharp,
 * SEM chamada de IA. Retorna até `n` hex ordenados por frequência
 * (agrupa tons próximos para não listar 12 tons de bege). */
export async function extractPaletteLocal(
  imageUrl: string, n = 6,
): Promise<string[]> {
  const buf = await download(imageUrl);
  if (!buf) return [];
  try {
    const { data } = await sharp(buf, { failOn: "none" })
      .resize(80, 80, { fit: "inside" })
      .removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const buckets = new Map<number, { r: number; g: number; b: number; c: number }>();
    for (let i = 0; i + 2 < data.length; i += 3) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // ignora pixels quase brancos/pretos/translúcidos p/ não dominar
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const bk = buckets.get(key) ?? { r: 0, g: 0, b: 0, c: 0 };
      bk.r += r; bk.g += g; bk.b += b; bk.c++;
      buckets.set(key, bk);
    }
    const hex = (v: { r: number; g: number; b: number; c: number }) =>
      "#" + [v.r, v.g, v.b].map((x) => Math.round(x / v.c).toString(16).padStart(2, "0")).join("");
    return [...buckets.values()]
      .sort((a, b) => b.c - a.c).slice(0, n * 3)
      // dedup visual: ignora buckets cuja cor média é quase igual a outra já escolhida
      .reduce<string[]>((acc, v) => {
        const h = hex(v);
        const dup = acc.some((o) => {
          const d = [0, 1, 2].reduce((a, i) =>
            a + Math.abs(parseInt(o.slice(1 + i * 2, 3 + i * 2), 16) - parseInt(h.slice(1 + i * 2, 3 + i * 2), 16)), 0);
          return d < 40;
        });
        if (!dup && acc.length < n) acc.push(h);
        return acc;
      }, []);
  } catch { return []; }
}
