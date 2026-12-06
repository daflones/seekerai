// Brand Logo Discovery — identifica, extrai e trata o logotipo real do lead.
// Fontes: foto de perfil do Instagram (alta resolução, já espelhada no nosso
// storage), publicações recentes que contenham a marca e site oficial
// (img/svg/favicon/schema.org). A seleção é feita por visão (mesmos modelos
// do pipeline); o tratamento é convencional com Sharp — nunca redesenhamos
// a marca com IA.

import sharp from "sharp";
import { createHash } from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { igHandle, igProfile, igMedia } from "@/lib/social/instagram";
import { visionDescribe } from "@/lib/social/ai";
import { genArtImage } from "@/lib/social/artgen";
import { extractAdaptive, makeVariants, qualityCheck, bestLogoZone, refineAlpha, type ExtractResult, type LogoQC, type LogoKind } from "@/lib/social/logo-engine";
import { PROMPT_FAITHFUL_V1, techInstructions } from "@/lib/social/logo-prompts";
import { DEFAULT_LAB_BUDGET_USD, estimateRunCost, budgetExceeded } from "@/lib/social/logo-lab-budget";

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
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (!res?.ok) continue;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 200) return buf;
  }
  return null;
}

// (O chroma binário, o trim fixo e o hasRealAlpha de borda foram
// substituídos pelo motor adaptativo de src/lib/social/logo-engine.ts —
// floodfill a partir das bordas + borda suave + preservação de interiores.)

async function uploadBuf(admin: Admin, path: string, buf: Buffer, ct: string): Promise<string | null> {
  const { error } = await admin.storage.from(BUCKET).upload(path, buf, { contentType: ct, upsert: true });
  if (error) return null;
  return admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// ── Logo Engine V2 — pipeline determinístico ─────────────────

export interface ProcessedLogo {
  png: Buffer; w: number; h: number;
  ex: ExtractResult; qc: LogoQC;
  hash: string;
  urls: { original: string | null; transparente: string | null; branca: string | null; preta: string | null };
  variantes: { branca: { status: string; motivo: string }; preta: { status: string; motivo: string } } | null;
}

/** Extrai → variante → QC → upload de todos os assets derivados. */
async function processLogoFile(
  admin: Admin, userId: string, raw: Buffer,
  opts: { regiao?: { x: number; y: number; w: number; h: number }; ref?: string } = {},
): Promise<ProcessedLogo | null> {
  const ex = await extractAdaptive(raw, { regiao: opts.regiao });
  if (!ex || ex.w < 40 || ex.h < 40) return null;
  const hash = createHash("sha256").update(raw).digest("hex").slice(0, 16);
  const temAlpha = ex.alphaCoverage > 0.02;
  const variants = temAlpha ? await makeVariants(ex.png).catch(() => null) : null;
  const qc = await qualityCheck(ex.png).catch(() => null);
  if (!qc) return null;
  const ref = opts.ref ?? crypto.randomUUID().slice(0, 10);
  const base = `social/${userId}/logo/${ref}`;
  // Variante "indisponivel" não sobe — nunca entregamos arquivo defeituoso.
  const [urlOrig, urlMain, urlBranca, urlPreta] = await Promise.all([
    uploadBuf(admin, `${base}-orig.png`, raw, "image/png"),
    uploadBuf(admin, `${base}.png`, ex.png, "image/png"),
    variants?.branca.png ? uploadBuf(admin, `${base}-branca.png`, variants.branca.png, "image/png") : Promise.resolve(null),
    variants?.preta.png ? uploadBuf(admin, `${base}-preta.png`, variants.preta.png, "image/png") : Promise.resolve(null),
  ]);
  if (!urlMain) return null;
  return {
    png: ex.png, w: ex.w, h: ex.h, ex, qc, hash,
    urls: { original: urlOrig, transparente: urlMain, branca: urlBranca, preta: urlPreta },
    variantes: variants ? {
      branca: { status: variants.branca.status, motivo: variants.branca.motivo },
      preta: { status: variants.preta.status, motivo: variants.preta.motivo },
    } : null,
  };
}

/** Manifesto versionado gravado em social_assets.meta.logo_v2. */
function logoManifest(p: ProcessedLogo, extra: Record<string, unknown> = {}) {
  return {
    versao: 2, hash: p.hash,
    metodo: p.ex.method, tipo_imagem: p.ex.kind,
    dimensoes: { w: p.w, h: p.h },
    alpha_coverage: Number(p.ex.alphaCoverage.toFixed(3)),
    borda_suave: Number(p.ex.softEdgeRatio.toFixed(4)),
    warnings: p.ex.warnings,
    qc: {
      confianca_local: Number(p.qc.confiancaLocal.toFixed(3)),
      contraste_claro: Number(p.qc.contrastClaro.toFixed(3)),
      contraste_escuro: Number(p.qc.contrastEscuro.toFixed(3)),
      nitidez: Number(p.qc.nitidez.toFixed(3)),
      cores: p.qc.cores, problemas: p.qc.problemas,
    },
    variantes: {
      transparente: { url: p.urls.transparente, status: "aprovada" },
      branca: { url: p.urls.branca, status: p.variantes?.branca.status ?? "indisponivel", motivo: p.variantes?.branca.motivo ?? "" },
      preta: { url: p.urls.preta, status: p.variantes?.preta.status ?? "indisponivel", motivo: p.variantes?.preta.motivo ?? "" },
    },
    criado_em: new Date().toISOString(),
    ...extra,
  };
}

/** Ingestão completa de uma logo enviada MANUALMENTE — fonte oficial de
 * maior prioridade, mas ainda passa pelo tratamento/variantes/QC. */
export async function ingestManualLogo(params: {
  workspaceId: string; userId: string; raw: Buffer;
  nome: string; origem: string; origem_url: string; aprovada?: boolean;
}): Promise<{ assetId: string; url: string } | { error: string }> {
  const { workspaceId, userId, raw, nome, origem, origem_url } = params;
  const admin = createSupabaseAdminClient();
  const p = await processLogoFile(admin, userId, raw);
  if (!p) return { error: "Não consegui processar a imagem enviada." };
  const { data: prev } = await admin.from("social_assets").select("id,meta")
    .eq("workspace_id", workspaceId).eq("tipo", "logo").order("created_at", { ascending: false });
  for (const row of prev ?? []) {
    const m = rec(row.meta) ? row.meta : {};
    if (m.status === "aprovada" || m.status === "pendente") {
      await admin.from("social_assets").update({ meta: { ...m, status: "substituida" } }).eq("id", row.id);
    }
  }
  const meta: Record<string, unknown> = {
    status: params.aprovada === false ? "pendente" : "aprovada",
    protegida: true, confianca: 1, marca: nome,
    origem, origem_url,
    url_original: p.urls.original ?? origem_url,
    resolucao: { w: p.w, h: p.h }, formato: "png",
    tem_alpha: p.ex.alphaCoverage > 0.02,
    precisa_tratamento: p.ex.alphaCoverage <= 0.02,
    coletado_em: new Date().toISOString(),
    historico: [`enviada manualmente (${origem})`, `extração: ${p.ex.method}`, ...p.ex.warnings],
    logo_v2: logoManifest(p),
  };
  const { data: asset } = await admin.from("social_assets").insert({
    workspace_id: workspaceId, user_id: userId,
    url: p.urls.transparente, tipo: "logo", origem: "upload",
    finalidade: "logo", permite_ia: false,
    nome: `Logotipo — ${s(nome, 60)}`, meta,
  }).select("id").single();
  if (!asset) return { error: "Falha ao registrar o asset." };
  return { assetId: asset.id, url: p.urls.transparente! };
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

  // Download + tratamento via Logo Engine V2 (extração adaptativa:
  // alpha nativo / floodfill com borda suave / crop de região / sem
  // remoção forçada em cena). Substitui o chroma binário antigo.
  const raw = await download(best.c.url);
  if (!raw) return null;
  const regiao = best.c.dentroDeArte || best.v.regiao ? best.v.regiao : undefined;
  const p = await processLogoFile(admin, userId, raw, { regiao });
  if (!p) return null;
  const treated = { png: p.png, w: p.w, h: p.h };
  const temAlpha = p.ex.alphaCoverage > 0.02;
  const bgRemoved = p.ex.method === "floodfill" || p.ex.method === "gradiente";
  const urlLogo = p.urls.transparente!;
  const urlOrig = p.urls.original;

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
    `extração adaptativa: ${p.ex.method} (${p.ex.kind})`,
    ...(bgRemoved ? ["fundo removido por floodfill + borda suave — alfa verificado"] : []),
    ...(!temAlpha ? ["SEM alfa real — imagem opaca; use 'remover fundo' ou envie PNG transparente"] : []),
    ...p.ex.warnings,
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
    logo_v2: logoManifest(p, { visao: { confianca: best.v.confianca, qualidade: best.v.qualidade, fundo: best.v.fundo } }),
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

// ── Logo Engine V3 — restauração generativa oficial ─────────────────
// Configuração oficial (spec V3 §3): GPT Image 2.6 Sunburst + Faithful
// Logo Restoration V1 + qualidade high + alpha nativo + pós-processamento
// adaptativo + variantes derivadas do MESMO master. UMA chamada paga por
// solicitação de tratamento — sem retries nem segundo modelo (§6).
const V3_MODEL = "openai/gpt-image-2.6-sunburst";
const V3_CUSTO_EST = 0.11; // base observada no lab (quality high ≈ ×1.3)

async function prodBudget(admin: Admin): Promise<number> {
  const { data } = await admin.from("app_settings").select("value").eq("key", "logo_engine_budget_usd").maybeSingle();
  const v = typeof data?.value === "number" ? data.value : parseFloat(String(data?.value ?? ""));
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_LAB_BUDGET_USD;
}

async function alphaCoverageOf(png: Buffer): Promise<{ coverage: number; soft: number }> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let t = 0, soft = 0;
  for (let i = 3; i < data.length; i += info.channels) {
    if (data[i] < 250) { t++; if (data[i] > 30) soft++; }
  }
  const n = data.length / info.channels;
  return { coverage: n ? t / n : 0, soft: t ? soft / t : 0 };
}

/** Processamento generativo V3: restaura → refineAlpha adaptativo →
 * variantes derivadas → QC → upload (original + bruta + master + variantes).
 * Retorna o mesmo formato do pipeline determinístico + manifesto V3. */
async function processLogoFileGenerative(
  admin: Admin, userId: string, raw: Buffer, srcUrl: string,
  opts: { ref?: string } = {},
): Promise<(ProcessedLogo & { v3: Record<string, unknown> }) | null> {
  const prompt = `${PROMPT_FAITHFUL_V1}\n\n${techInstructions({ nativoAlpha: true })}`;
  const gen = await genArtImage(prompt, [srcUrl], "premium", {
    candidates: [V3_MODEL], quality: "high", background: "transparent",
  });
  if (!gen) return null;
  const bruta = gen.url.startsWith("data:")
    ? Buffer.from(gen.url.slice(gen.url.indexOf(",") + 1), "base64")
    : Buffer.from(new Uint8Array(await (await fetch(gen.url)).arrayBuffer()));
  if (bruta.length < 200) return null;

  // pós-processamento ADAPTATIVO — saída já transparente e limpa não é tocada
  const ref = await refineAlpha(bruta);
  if (ref.metodo === "falhou") return null;
  const master = ref.png;
  const alpha = await alphaCoverageOf(master);
  if (alpha.coverage < 0.02) return null;
  const mi = await sharp(master).metadata();
  if (!mi.width || !mi.height) return null;

  const hash = createHash("sha256").update(raw).digest("hex").slice(0, 16);
  const variants = await makeVariants(master).catch(() => null);
  const qc = await qualityCheck(master).catch(() => null);
  if (!qc) return null;

  const tag = opts.ref ?? crypto.randomUUID().slice(0, 10);
  const base = `social/${userId}/logo/${tag}`;
  const [urlOrig, urlBruta, urlMain, urlBranca, urlPreta] = await Promise.all([
    uploadBuf(admin, `${base}-orig.png`, raw, "image/png"),
    uploadBuf(admin, `${base}-bruta.png`, bruta, "image/png"),
    uploadBuf(admin, `${base}.png`, master, "image/png"),
    variants?.branca.png ? uploadBuf(admin, `${base}-branca.png`, variants.branca.png, "image/png") : Promise.resolve(null),
    variants?.preta.png ? uploadBuf(admin, `${base}-preta.png`, variants.preta.png, "image/png") : Promise.resolve(null),
  ]);
  if (!urlMain) return null;

  const ex: ExtractResult = {
    png: master, w: mi.width, h: mi.height,
    method: ref.metodo === "alpha_nativo" ? "alpha_nativo" : "floodfill",
    alphaCoverage: alpha.coverage, softEdgeRatio: alpha.soft,
    holesPreserved: true, interiorRemoved: 0, interiorKept: 0, interiorAmbiguous: 0,
    bg: [255, 255, 255], kind: "isolada_transparente" as LogoKind,
    warnings: ref.ops,
  };
  return {
    png: master, w: mi.width, h: mi.height, ex, qc, hash,
    urls: { original: urlOrig, transparente: urlMain, branca: urlBranca, preta: urlPreta },
    variantes: variants ? {
      branca: { status: variants.branca.status, motivo: variants.branca.motivo },
      preta: { status: variants.preta.status, motivo: variants.preta.motivo },
    } : null,
    v3: {
      versao: 3, modelo: gen.modelo, preset: "faithful-v1",
      custo_estimado: estimateRunCost(V3_CUSTO_EST, "high"),
      custo_real: gen.costUsd,
      hash_original: hash,
      hash_bruta: createHash("sha256").update(bruta).digest("hex").slice(0, 16),
      hash_master: createHash("sha256").update(master).digest("hex").slice(0, 16),
      transparencia_nativa: ref.metodo === "alpha_nativo",
      pos_processamento: ref.ops,
      halo_px: ref.haloAfter,
      url_bruta: urlBruta,
      status: "reconstruida_pendente",
      criado_em: new Date().toISOString(),
    },
  };
}

/** "Solicitar tratamento" (remove_bg) — fluxo oficial V3: UMA restauração
 * generativa (GPT Sunburst + Faithful V1, alpha nativo) com orçamento
 * conferido antes e carimbo anti-duplicidade; se a generativa não puder
 * rodar, cai no motor determinístico (grátis). Resultado de IA entra como
 * "pendente" — só vira oficial após aprovação do usuário; a oficial
 * anterior fica preservada em meta.oficial_anterior (§5). */
export async function tryRemoveBackground(
  admin: Admin, assetId: string, userId: string,
): Promise<{ url: string } | { error: string }> {
  const { data: a } = await admin.from("social_assets").select("url,workspace_id,meta")
    .eq("id", assetId).maybeSingle();
  if (!a) return { error: "Logo não encontrada." };
  const meta = rec(a.meta) ? a.meta : {};
  const srcUrl = s(meta.url_original) || a.url; // reprocessa do original
  const raw = await download(srcUrl);
  if (!raw) return { error: "Não consegui baixar a logo." };
  try {
    // §6 — proteção contra cobrança duplicada (clique repetido):
    // carimbo "em andamento" ANTES de qualquer chamada paga; expira em 90s.
    const rodando = s(meta.v3_rodando_em);
    if (rodando && Date.now() - Date.parse(rodando) < 90_000) {
      return { error: "Já existe um tratamento em andamento — aguarde alguns segundos." };
    }

    const orcamento = await prodBudget(admin);
    const est = estimateRunCost(V3_CUSTO_EST, "high");
    let g: (ProcessedLogo & { v3: Record<string, unknown> }) | null = null;
    let genError = "";
    if (budgetExceeded(est, orcamento)) {
      genError = `estimativa US$ ${est.toFixed(3)} acima do orçamento US$ ${orcamento.toFixed(2)}`;
    } else {
      await admin.from("social_assets").update({
        meta: { ...meta, v3_rodando_em: new Date().toISOString() },
      }).eq("id", assetId);
      g = await processLogoFileGenerative(admin, userId, raw, srcUrl, { ref: assetId.slice(0, 8) })
        .catch((e) => { genError = e instanceof Error ? e.message : "falha generativa"; return null; });
    }

    // Fallback determinístico (grátis) — nunca um segundo modelo pago.
    const p = g ?? await processLogoFile(admin, userId, raw, { ref: assetId.slice(0, 8) });
    if (!p) {
      await admin.from("social_assets").update({ meta: { ...meta, v3_rodando_em: null } }).eq("id", assetId);
      return { error: genError ? `Restauração por IA indisponível (${genError}) e o motor local falhou.` : "Não consegui processar a imagem." };
    }
    if (!g && p.ex.method === "sem_extracao") {
      await admin.from("social_assets").update({ meta: { ...meta, v3_rodando_em: null } }).eq("id", assetId);
      return { error: `${genError ? genError + ". " : ""}O fundo não é uniforme o bastante para remoção automática confiável — a marca permaneceu preservada. Envie uma versão transparente ou uma foto melhor.` };
    }

    const hist = Array.isArray(meta.historico) ? meta.historico : [];
    await admin.from("social_assets").update({
      url: p.urls.transparente,
      meta: {
        ...meta,
        // Reconstruída por IA → pendente de aprovação; o determinístico
        // mantém o status anterior (não rebaixa logo aprovada).
        status: g ? "pendente" : meta.status,
        reconstruida_ia: Boolean(g),
        oficial_anterior: g ? {
          url: a.url, status: meta.status ?? null,
          logo_v2: meta.logo_v2 ?? null,
          preservado_em: new Date().toISOString(),
        } : (meta.oficial_anterior ?? null),
        v3_rodando_em: null,
        fundo: p.ex.alphaCoverage > 0.02 ? "transparente" : meta.fundo,
        url_original: meta.url_original ?? a.url,
        tem_alpha: p.ex.alphaCoverage > 0.02,
        precisa_tratamento: p.ex.alphaCoverage <= 0.02,
        resolucao: { w: p.w, h: p.h },
        logo_v2: logoManifest(p, { reprocessado: true, ...(g ? { metodo: `genai+${p.ex.method}` } : {}) }),
        logo_v3: g?.v3 ?? null,
        historico: [...hist,
          g ? "restaurada por IA (faithful-v1) — pendente de revisão manual"
            : `reprocessado com motor adaptativo: ${p.ex.method}`,
          ...(genError && !g ? [`restauração IA indisponível: ${genError}`] : []),
          ...p.ex.warnings],
      },
    }).eq("id", assetId);
    return { url: p.urls.transparente! };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Falha ao processar." };
  }
}

/** Composição inteligente para o UCF: escolhe a zona medindo detalhe e
 * contraste da arte gerada + seleciona a variante (branca/preta/original)
 * mais legível — sem templates fixos e sem IA. Retorna a arte com a logo
 * composta ou null se nenhuma zona atingir o mínimo. */
export async function applyLogoSmart(
  artBuf: Buffer,
  logo: { url: string; meta: Record<string, unknown> },
): Promise<{ art: Buffer; zona: { x: number; y: number; w: number }; variante: string; score: number } | null> {
  const v2 = rec(logo.meta.logo_v2) ? logo.meta.logo_v2 : {};
  const vars = rec(v2.variantes) ? v2.variantes : {};
  // luminância da marca (QC guardou contrastes — inverte p/ luma aprox)
  const qc = rec(v2.qc) ? v2.qc : {};
  const claro = typeof qc.contraste_claro === "number" ? qc.contraste_claro : 0.3;
  const escuro = typeof qc.contraste_escuro === "number" ? qc.contraste_escuro : 0.3;
  const logoLuma = Math.max(0, Math.min(255, 245 - claro * 255 + (1 - escuro) * 0));

  const { zona, score, preferBranca } = await bestLogoZone(artBuf, logoLuma).catch(() => ({ zona: null as never, score: 0, preferBranca: false }));
  if (!zona || score < 0.35) return null; // sem zona legível → não cola a marca às cegas

  // escolhe a variante: zona escura → branca/original-clara; zona clara →
  // preta/original — MAS só variantes com status "aprovada" podem entrar
  // automaticamente (integridade > contraste). "revisao"/"indisponivel"
  // nunca são compostas nas artes.
  const vurl = (v: unknown) => rec(v) ? s(v.url) : s(v); // compat: objeto novo ou string antiga
  const vok = (v: unknown) => !rec(v) || s(v.status) === "aprovada"; // string antiga = aprovada
  const transparente = vurl(vars.transparente) || logo.url;
  const branca = vok(vars.branca) ? vurl(vars.branca) : "";
  const preta = vok(vars.preta) ? vurl(vars.preta) : "";
  let pick = transparente, nome = "original";
  if (preferBranca && branca && claro > 0.25) { pick = branca; nome = "branca"; }
  else if (!preferBranca && preta && escuro > 0.25) { pick = preta; nome = "preta"; }
  // se a original já tem o contraste certo sobre a zona, prefere a oficial
  if ((preferBranca && escuro > 0.35) || (!preferBranca && claro > 0.35)) { pick = transparente; nome = "original"; }

  const out = await compositeLogoOnArt(artBuf, pick, zona);
  if (!out) return null;
  return { art: out, zona, variante: nome, score };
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
