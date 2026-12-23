// Busca inteligente de leads — porte do places-search (edge) pro Gen
// Service, com pipeline de qualificação: prioriza estabelecimentos com
// Instagram e sem site, expande pra região vizinha quando falta lead e
// faz fallback pra quem tem Insta + site fraco. Progresso vai pro SSE
// (/stream/:jobId) e pro banco (search_jobs.eventos) como fallback.

import {
  asString,
  fail,
  httpError,
  isRecord,
  json,
  readJson,
  requirePost,
  requireUser,
  reserveAction,
  serviceClient,
  serverKey,
  settleAction,
  sha256Hex,
} from "./common.ts";
import { getSetting, requireSecret, serperApiKeys } from "./secrets.ts";
import { igProfileCached } from "./instagram.ts";
import { notifyError, type NotifyErrorInput } from "./notify.ts";
import { callingCodeFor, toE164 } from "./phone.ts";
import { emitJobEvent, shouldPersistProgress } from "./bus.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface SearchBody {
  query?: string;
  serviceSlug?: string;
  requestRef?: string;
  regionCode?: string;
  jobId?: string;
  /** "Brasil todo": cidades onde varrer (a busca roda em várias de uma vez). */
  cidades?: unknown;
  /** Nicho puro ("Barbearias") — monta "<nicho> em <cidade>" pra cada cidade. */
  nicho?: unknown;
}

interface NormalizedPlace {
  id: string | null;
  nome: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  telefone: string | null;
  site: string | null;
  avaliacao: number | null;
  totalAvaliacoes: number | null;
  status: string | null;
  categoria: string | null;
  mapsUrl: string | null;
  imagem: string | null;
  pais: string | null;
  lat: number | null;
  lng: number | null;
  whatsapp: boolean | null;
  instagram: string | null;
  horariosLabel?: [string, string][] | null;
  ig?: IgProfile | null;
  siteCheck?: SiteCheck | null;
  leadId?: string | null;
  sitePronto?: boolean;
  /** Prioridade da busca inteligente: alta = Insta sem site. */
  prioridade?: "alta" | "media" | "baixa";
}

interface IgProfile {
  seguidores: number | null;
  posts: number | null;
  curtidas: number | null;
  foto: string | null;
  bio: string | null;
  verificado: boolean;
}

interface SiteCheck {
  estado: "bom" | "ok" | "desatualizado" | "fora";
  sinais: string[];
}

/** Viés geográfico pra rodadas de expansão (localidade próxima). */
interface GeoBias { lat: number; lng: number; radiusM: number }

interface LeadSearchConfig {
  targets: Record<string, number>;
  poolMultiplier: number;
  smartFilter: boolean;
  expandRounds: number;
  expandRadiusKm: number;
  fallbackSiteOk: boolean;
  /** Só entrega quem NÃO tem site — os com site são trocados por vizinhos sem site. */
  onlyNoSite: boolean;
}

/** Na demo a expansão fica nos bairros da própria cidade buscada. */
const DEMO_RADIUS_KM = 5;

const DEFAULT_SEARCH_CFG: LeadSearchConfig = {
  targets: { default: 20, essencial: 20, pro: 40, king: 60 },
  poolMultiplier: 2,
  smartFilter: true,
  expandRounds: 2,
  expandRadiusKm: 25,
  fallbackSiteOk: true,
  onlyNoSite: true,
};

async function searchConfig(): Promise<LeadSearchConfig> {
  const raw = await getSetting<Record<string, unknown>>("lead_search", {});
  const cfg = { ...DEFAULT_SEARCH_CFG };
  if (isRecord(raw)) {
    if (isRecord(raw.targets)) {
      for (const [k, v] of Object.entries(raw.targets)) {
        if (typeof v === "number" && v >= 5 && v <= 200) cfg.targets[k] = Math.trunc(v);
      }
    }
    if (typeof raw.pool_multiplier === "number") {
      cfg.poolMultiplier = Math.min(4, Math.max(1, raw.pool_multiplier));
    }
    if (typeof raw.smart_filter === "boolean") cfg.smartFilter = raw.smart_filter;
    if (typeof raw.expand_rounds === "number") {
      cfg.expandRounds = Math.min(4, Math.max(0, Math.trunc(raw.expand_rounds)));
    }
    if (typeof raw.expand_radius_km === "number") {
      cfg.expandRadiusKm = Math.min(100, Math.max(5, raw.expand_radius_km));
    }
    if (typeof raw.fallback_site_ok === "boolean") cfg.fallbackSiteOk = raw.fallback_site_ok;
    if (typeof raw.only_no_site === "boolean") cfg.onlyNoSite = raw.only_no_site;
  }
  return cfg;
}

/* ---------- provedor: Google Maps (scraper próprio, Serper de reserva) ---------- */

/**
 * Página do scraper próprio (services/maps-scraper), que responde no formato
 * do Serper. null = não configurado, falhou ou veio vazio: quem chama usa o Serper.
 */
async function ownMapsPage(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const base = process.env.MAPS_SCRAPER_URL?.replace(/\/+$/, "");
  const token = process.env.MAPS_SCRAPER_TOKEN;
  if (!base || !token) return null;
  try {
    const res = await fetch(`${base}/maps`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    const data: unknown = await res.json();
    if (res.ok && isRecord(data) && Array.isArray(data.places)) {
      // Página 1 vazia é suspeita (confere no Serper); as seguintes só acabaram.
      if (data.places.length || typeof body.page === "number") return data;
    }
    console.warn(`[maps] scraper próprio sem resultado (HTTP ${res.status}); usando Serper`);
  } catch (err) {
    console.warn("[maps] scraper próprio falhou; usando Serper:", err instanceof Error ? err.message : err);
  }
  return null;
}

/**
 * "Barbearias em Campinas, SP" → "Barbearias". Com a cidade no texto, o Google
 * ignora o centro do mapa e a busca por vizinhos repete os mesmos lugares.
 */
export function nicheOnly(query: string): string {
  const [head] = query.split(",");
  return /^(.*\S)\s+(?:em|in|en|à|a)\s+\S/i.exec(head)?.[1] ?? query;
}

/** Google Maps — horários em pt-BR, thumbnail e categoria local. */
async function searchMaps(
  query: string, regionCode: string, pages = 1, bias?: GeoBias,
): Promise<NormalizedPlace[]> {
  const keys = await serperApiKeys();
  const deadKeys = new Set<string>();
  const fetchPage = async (page: number, ll: string | null) => {
    const body = {
      q: bias ? nicheOnly(query) : query,
      gl: regionCode.toLowerCase(),
      hl: "pt-br",
      num: 20,
      // Viés da expansão: "@lat,lng,zoom" centra o mapa na região nova.
      ...(bias && page === 1 ? { ll: `@${bias.lat},${bias.lng},14z` } : {}),
      ...(page > 1 ? { page, ll } : {}),
    };
    const own = await ownMapsPage(body);
    if (own) return own;
    for (const key of keys.filter((k) => !deadKeys.has(k))) {
      const res = await fetch("https://google.serper.dev/maps", {
        method: "POST",
        headers: { "X-API-KEY": key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      }).catch(() => null);
      if (res?.ok) return await res.json().catch(() => null);
      deadKeys.add(key);
    }
    return null;
  };
  const first = await fetchPage(1, null);
  if (!first) throw httpError(502, "Busca indisponível no momento");
  const pages_ = [first];
  const ll = asString(first.ll, 100);
  if (pages > 1 && ll) {
    pages_.push(...await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => fetchPage(i + 2, ll)),
    ));
  }
  const places = pages_.flatMap((data) =>
    isRecord(data) && Array.isArray(data.places) ? data.places : []);
  if (!places.length) throw httpError(502, "A busca não retornou resultados");

  const parseAddress = (address: string | null) => {
    // "Cidade - UF" só existe no Brasil; fora, "... - ON" viraria cidade errada.
    if (regionCode.toUpperCase() !== "BR") return { bairro: null, cidade: null, uf: null };
    const parts = (address ?? "").split(", ");
    const ufIdx = parts.findIndex((s) => / - [A-Za-z]{2}$/.test(s.trim()));
    const ufPart = ufIdx >= 0 ? parts[ufIdx].split(" - ") : null;
    const ruaBairro = parts[0]?.split(" - ");
    return {
      bairro: ruaBairro && ruaBairro.length > 1 ? asString(ruaBairro[ruaBairro.length - 1], 150) : null,
      cidade: ufPart ? asString(ufPart[0], 150) : null,
      uf: ufPart ? asString(ufPart[1], 50)?.toUpperCase() ?? null : null,
    };
  };

  const DAY_ORDER = [
    "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira",
    "sexta-feira", "sábado", "domingo",
  ];

  return places.filter(isRecord).map((p) => {
    const addr = parseAddress(asString(p.address, 500));
    const oh = isRecord(p.openingHours) ? p.openingHours : null;
    const horariosLabel = oh
      ? DAY_ORDER.flatMap((d): [string, string][] => {
        const h = asString(oh[d], 120);
        return h ? [[d[0].toUpperCase() + d.slice(1), h]] : [];
      })
      : [];
    const cid = asString(p.cid, 200);
    return {
      id: asString(p.placeId ?? p.cid ?? p.fid, 300),
      nome: asString(p.title),
      endereco: asString(p.address, 500),
      bairro: addr.bairro,
      cidade: addr.cidade,
      uf: addr.uf,
      pais: regionCode.toUpperCase(),
      telefone: asString(p.phoneNumber),
      site: asString(p.website, 500),
      avaliacao: typeof p.rating === "number" ? p.rating : null,
      totalAvaliacoes: typeof p.ratingCount === "number" ? p.ratingCount : null,
      status: "OPERATIONAL",
      categoria: asString(p.type, 150),
      mapsUrl: cid ? `https://www.google.com/maps?cid=${cid}` : null,
      imagem: asString(p.thumbnailUrl, 1200),
      lat: typeof p.latitude === "number" ? p.latitude : null,
      lng: typeof p.longitude === "number" ? p.longitude : null,
      whatsapp: null,
      instagram: null,
      horariosLabel: horariosLabel.length ? horariosLabel : null,
    };
  });
}

/* ---------- enriquecimento (idêntico à edge) ---------- */

function extractInstagram(place: NormalizedPlace): void {
  const existing = place.instagram;
  if (existing) {
    const match = existing.match(/instagram\.com\/([A-Za-z0-9._%]+)/i);
    const handle = match ? match[1] : existing.replace(/^@/, "").replace(/\/+$/, "");
    if (/^[A-Za-z0-9._%]{1,60}$/.test(handle)) place.instagram = `@${handle}`;
  }
  if (place.site && /instagram\.com\//i.test(place.site)) {
    const match = place.site.match(/instagram\.com\/(?:p\/)?([A-Za-z0-9._%]+)/i);
    if (match && !["explore", "reel", "reels", "stories", "p", "tv"]
      .includes(match[1].toLowerCase())) {
      if (!place.instagram) place.instagram = `@${match[1]}`;
    }
    place.site = null;
  }
}

async function enrichInstagram(places: NormalizedPlace[], cap = 8): Promise<void> {
  const comIg = places.filter((p) => p.instagram).slice(0, cap);
  if (!comIg.length) return;

  const applyProfile = (p: NormalizedPlace, prof: {
    seguidores: number | null; posts: number | null; curtidas: number | null;
    foto: string | null; bio: string | null; verificado: boolean; whatsapp?: string | null;
  }) => {
    p.ig = {
      seguidores: prof.seguidores, posts: prof.posts, curtidas: prof.curtidas,
      foto: prof.foto, bio: prof.bio, verificado: prof.verificado,
    };
    if (prof.whatsapp && !p.telefone) {
      p.telefone = `+${prof.whatsapp}`;
      p.whatsapp = true;
    }
  };

  // Fonte única: ScrapeCreators (com cache ig_cache). Sem fallback.
  await Promise.all(comIg.map(async (p) => {
    const handle = p.instagram!.replace(/^@/, "");
    try {
      const prof = await igProfileCached(handle);
      if (prof) applyProfile(p, prof);
    } catch { /* perfil indisponível — lead segue sem métricas */ }
  }));
}

function instagramFromHtml(html: string): string | null {
  const match = html.match(
    /instagram\.com\/(?!p\/|reel|explore|stories|tv)([A-Za-z0-9._]{2,40})/i,
  );
  if (!match) return null;
  const handle = match[1].replace(/\.+$/, "");
  return /^[A-Za-z0-9._]{2,40}$/.test(handle) ? `@${handle}` : null;
}

async function scanWebsite(site: string): Promise<SiteCheck & { instagram?: string | null }> {
  const url = site.startsWith("http") ? site : `https://${site}`;
  let html = "";
  let finalUrl = url;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "SeekerAiBot/1.0 (+https://seekerai.digital)" },
      signal: AbortSignal.timeout(8_000),
    });
    finalUrl = res.url;
    if (res.status >= 400) {
      return { estado: "fora", sinais: [`respondeu erro ${res.status}`] };
    }
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html")) {
      return { estado: "ok", sinais: ["responde, mas não é uma página comum"] };
    }
    const reader = res.body?.getReader();
    if (reader) {
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (total < 180_000) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        chunks.push(value);
        total += value.length;
      }
      reader.cancel().catch(() => {});
      html = new TextDecoder().decode(
        chunks.reduce((acc, c) => {
          const next = new Uint8Array(acc.length + c.length);
          next.set(acc); next.set(c, acc.length);
          return next;
        }, new Uint8Array(0)),
      );
    }
  } catch {
    return { estado: "fora", sinais: ["não respondeu — fora do ar ou bloqueou"] };
  }

  const sinais: string[] = [];
  let penal = 0;
  const lower = html.toLowerCase();

  if (!finalUrl.startsWith("https://")) {
    penal += 2;
    sinais.push("sem cadeado de segurança (HTTP)");
  }
  if (!lower.includes('name="viewport"') && !lower.includes("name='viewport'")) {
    penal += 2;
    sinais.push("não é adaptado para celular");
  }
  if (!/<title[^>]*>[^<]{3,}<\/title>/i.test(html)) {
    penal += 1;
    sinais.push("sem título configurado");
  }
  const years = [...lower.matchAll(/(?:©|&copy;|copyright)\s*(?:\(c\)\s*)?(20\d{2})/g)]
    .map((m) => Number(m[1]));
  const currentYear = new Date().getFullYear();
  const lastYear = years.length ? Math.max(...years) : null;
  if (lastYear !== null && currentYear - lastYear >= 2) {
    penal += 2;
    sinais.push(`parado desde ${lastYear}`);
  }
  const generator = lower.match(/name=["']generator["'][^>]*content=["']([^"']+)/i)?.[1] ?? "";
  if (/wordpress/i.test(generator)) sinais.push("feito em WordPress");
  if (/(?:wix|weebly|sitebuilder)/i.test(generator)) {
    penal += 1;
    sinais.push("feito em construtor gratuito");
  }
  if (/facebook\.com|instagram\.com/.test(lower) === false && sinais.length === 0) {
    sinais.push("sem links de redes sociais");
  }

  const estado: SiteCheck["estado"] = penal >= 4
    ? "desatualizado"
    : penal >= 2
    ? "ok"
    : "bom";
  if (sinais.length === 0) sinais.push("site moderno e bem mantido");
  return { estado, sinais, instagram: instagramFromHtml(html) };
}

async function scanWebsites(places: NormalizedPlace[]): Promise<void> {
  const comSite = places.filter((p) => p.site).slice(0, 30);
  const batch = 12;
  for (let i = 0; i < comSite.length; i += batch) {
    await Promise.all(
      comSite.slice(i, i + batch).map(async (p) => {
        try {
          const { instagram, ...check } = await scanWebsite(p.site!);
          p.siteCheck = check;
          if (instagram && !p.instagram) p.instagram = instagram;
        } catch {
          p.siteCheck = null;
        }
      }),
    );
  }
}

async function checkWhatsapps(places: NormalizedPlace[], regionCode: string): Promise<void> {
  const ccFor = (p: NormalizedPlace) => callingCodeFor(p.pais ?? regionCode);
  const numbers = places
    .map((p) => toE164(p.telefone, ccFor(p)))
    .filter((d): d is string => d !== null);
  if (numbers.length === 0) return;
  try {
    const base = (await requireSecret("EVOLUTION_API_URL")).replace(/\/+$/, "");
    const instance = await requireSecret("EVOLUTION_INSTANCE");
    const res = await fetch(`${base}/chat/whatsappNumbers/${instance}`, {
      method: "POST",
      headers: {
        apikey: await requireSecret("EVOLUTION_API_KEY"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ numbers }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      console.error("[whatsapp-batch] evolution respondeu", res.status);
      return;
    }
    const data = (await res.json().catch(() => [])) as unknown;
    const exists = new Map<string, boolean>();
    if (Array.isArray(data)) {
      for (const entry of data) {
        if (!isRecord(entry)) continue;
        const raw = asString(entry.number) ?? asString(entry.jid)?.split("@")[0] ?? null;
        if (raw) exists.set(raw.replace(/\D/g, ""), entry.exists === true);
      }
    }
    for (const place of places) {
      const phone = toE164(place.telefone, ccFor(place));
      place.whatsapp = phone ? exists.get(phone) ?? null : null;
    }
  } catch (err) {
    console.error("[whatsapp-batch] falhou:", err instanceof Error ? err.message : err);
  }
}

/* ---------- classificação inteligente ---------- */

// Quanto menor o tier, melhor o lead pro objetivo do produto:
//   0 = Instagram + sem site   → o lead dos sonhos
//   1 = Instagram + site fraco/qualquer (fallback_site_ok)
//   2 = sem Instagram + sem site
//   3 = resto (site bom ou sem IG com site)
function leadTier(p: NormalizedPlace, fallbackSiteOk: boolean): number {
  const temIg = Boolean(p.instagram);
  const temSite = Boolean(p.site);
  if (temIg && !temSite) return 0;
  if (temIg && temSite) {
    if (!fallbackSiteOk) return 3;
    return p.siteCheck?.estado === "bom" ? 3 : 1;
  }
  if (!temIg && !temSite) return 2;
  return 3;
}

function leadScore(p: NormalizedPlace): number {
  return (p.telefone ? 4 : 0) + (p.whatsapp === true ? 2 : 0) +
    (p.instagram ? 1.5 : 0) +
    (p.status === "OPERATIONAL" ? 1 : 0) + (p.avaliacao ?? 0) / 10 +
    (!p.site ? 3 : p.siteCheck?.estado === "fora" ? 2.5
      : p.siteCheck?.estado === "desatualizado" ? 2 : 0);
}

// Badge segue o tier real: "media" = Instagram + site fraco (tier 1).
// Tier 2 (sem IG + sem site) não ganha selo próprio — os badges de site
// e Instagram do card já contam a história, sem redundância.
function prioridadeOf(tier: number): "alta" | "media" | "baixa" {
  return tier === 0 ? "alta" : tier === 1 ? "media" : "baixa";
}

/** Versão enxuta pro feed ao vivo — o card se forma enquanto busca. */
function litePlace(p: NormalizedPlace) {
  return {
    id: p.id, nome: p.nome, imagem: p.imagem, cidade: p.cidade, uf: p.uf, bairro: p.bairro,
    lat: p.lat, lng: p.lng, ig: p.ig?.foto ? { foto: p.ig.foto } : null,
    instagram: p.instagram, site: p.site,
    siteCheck: p.siteCheck ? { estado: p.siteCheck.estado } : null,
    whatsapp: p.whatsapp, avaliacao: p.avaliacao, totalAvaliacoes: p.totalAvaliacoes,
    categoria: p.categoria, prioridade: p.prioridade ?? null,
  };
}

/* ---------- orquestração ---------- */

export async function handleSearch(req: Request): Promise<Response> {
  const notifyCtx: NotifyErrorInput = { onde: "places-search", erro: "" };
  try {
    requirePost(req);
    const isDemo = req.headers.get("x-seeker-demo") ===
      (await sha256Hex(`seeker-demo:${serverKey()}`))
        .slice(0, 32);
    const user = isDemo
      ? { id: "demo", email: null }
      : await requireUser(req);
    notifyCtx.usuario = { id: user.id, email: asString((user as Record<string, unknown>).email) };
    const body = await readJson<SearchBody>(req);

    const query = asString(body.query, 300)?.trim();
    const service = asString(body.serviceSlug, 60);
    const requestRef = asString(body.requestRef, 150);
    const jobId = asString(body.jobId, 40);
    const regionCode = (asString(body.regionCode, 2) ?? "BR").toUpperCase();
    if (!query || (!isDemo && (!service || !requestRef))) {
      throw httpError(400, "Informe query, serviceSlug e requestRef");
    }
    notifyCtx.contexto = `busca "${query}" · serviço ${service} · região ${regionCode}`;
    // "Brasil todo": lista de cidades (até 12) — varre várias ao mesmo tempo.
    const nicho = asString(body.nicho, 80)?.trim() ?? null;
    const cidades = Array.isArray(body.cidades) && nicho
      ? body.cidades.map((c) => asString(c, 80)?.trim()).filter((c): c is string => Boolean(c)).slice(0, 12)
      : [];
    const national = cidades.length > 1;

    const db = serviceClient();
    // Progresso: SSE em tempo real + RPC atômico no banco (fallback).
    const progress = async (p: number, etapa: string) => {
      if (!jobId) return;
      emitJobEvent(jobId, p, etapa);
      if (!shouldPersistProgress(jobId, p)) return;
      await db.rpc("report_job_event", {
        p_table: "search_jobs", p_id: jobId,
        p_pct: p, p_etapa: etapa,
      }).then(() => {}, () => {});
    };
    // Estabelecimentos confirmados aparecem ao vivo no feed do usuário.
    const emitAchados = (places: NormalizedPlace[], p: number, etapa: string) => {
      if (!jobId || !places.length) return;
      emitJobEvent(jobId, p, etapa, { achados: places.map(litePlace) });
    };

    const [{ data: profile }, { data: sub }, replay, cfg] = await Promise.all([
      isDemo
        ? Promise.resolve({ data: null })
        : db.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      isDemo
        ? Promise.resolve({ data: null })
        : db.from("subscriptions").select("plans(slug)").eq("user_id", user.id)
          .eq("status", "active").limit(1).maybeSingle(),
      getSetting("search_replay", "off"),
      searchConfig(),
    ]);
    // Lugares: Google Maps (scraper próprio, Serper de reserva). Instagram via
    // ScrapeCreators. "serper" fica porque entra no hash da reserva e no histórico.
    const provider = "serper";
    const isAdmin = profile?.role === "admin";
    const planSlug = (sub?.plans as { slug?: unknown } | null)?.slug;
    const planSlugStr = typeof planSlug === "string" ? planSlug : "default";
    // Quantos leads a busca tenta entregar — configurável por plano no admin.
    const planTarget = isDemo ? 15
      : isAdmin ? (cfg.targets.king ?? 60)
      : (cfg.targets[planSlugStr] ?? cfg.targets.default ?? 20);
    // Pool maior que o target: a filtragem inteligente descarta parte dos
    // resultados, então busca-se a mais pra sobrar lead qualificado.
    const poolTarget = cfg.smartFilter
      ? Math.min(150, Math.ceil(planTarget * cfg.poolMultiplier))
      : planTarget;
    const providerPages = Math.max(1, Math.ceil(poolTarget / 20));

    // Replay de demonstração: somente para admin, sem chamar API nem cobrar.
    if (replay === "on" && isAdmin) {
      const { data: runs } = await db
        .from("search_runs")
        .select("id, query, provider, results, created_at")
        .order("created_at", { ascending: false })
        .limit(25);
      const list = runs ?? [];
      const match = list.find((r) => r.query.toLowerCase().trim() === query.toLowerCase())
        ?? list[0];
      if (!match) {
        throw httpError(404,
          "Replay ativo, mas nenhuma busca foi salva ainda. Desative o replay ou rode uma busca real.");
      }
      return json({
        resultados: match.results,
        provedor: match.provider,
        replay: true,
        runOriginal: match.query,
        creditosCobrados: 0,
      });
    }

    const inputHash = await sha256Hex(
      JSON.stringify({ query, regionCode, service, provider }),
    );
    const reservation = isDemo ? { cost: 0 } : await reserveAction(db, {
      userId: user.id,
      action: "search",
      businessRef: null,
      service: service ?? "",
      inputHash,
      requestRef: requestRef ?? "",
    });

    try {
      // Cidades da varredura nacional: 6 na primeira rodada, 3 por expansão.
      let cityCursor = 0;
      const nextCities = (n: number) => {
        const out = cidades.slice(cityCursor, cityCursor + n);
        cityCursor += out.length;
        return out;
      };
      const runProviders = async (bias?: GeoBias, pages = providerPages) => {
        try {
          if (national) {
            const batch = nextCities(bias ? 3 : 6);
            if (!batch.length) return { resultados: [] as NormalizedPlace[], provedor: "serper" };
            const per = Math.max(1, Math.ceil(pages / batch.length));
            const lists = await Promise.all(batch.map((c) =>
              searchMaps(`${nicho} em ${c}`, regionCode, per).catch(() => [] as NormalizedPlace[])));
            const all = lists.flat();
            if (!all.length) throw httpError(502, "A busca não retornou resultados");
            return { resultados: all, provedor: "serper" };
          }
          return { resultados: await searchMaps(query, regionCode, pages, bias), provedor: "serper" };
        } catch (err) {
          throw err instanceof Error ? err : httpError(502, "Busca indisponível no momento. Tente novamente em instantes.");
        }
      };

      await progress(10, "Consultando provedores de mapa");
      let round = await runProviders();
      let resultados = round.resultados;
      const provedor = round.provedor;

      // Dedup global — a expansão pode re-trazer lugar já visto.
      const seen = new Set<string>();
      const keyOf = (p: NormalizedPlace) =>
        (p.id ?? `${p.nome}|${p.endereco}`).toLowerCase();
      resultados = resultados.filter((p) => {
        const k = keyOf(p);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });

      await progress(30, `${resultados.length} estabelecimentos encontrados`);
      for (const place of resultados) extractInstagram(place);
      // Centro tirado de todos os achados, antes do filtro: mesmo que ninguém
      // da 1ª página sirva, a demo ainda sabe onde procurar vizinhos.
      const centerOf = (places: NormalizedPlace[]) => {
        const pts = places.filter((p) => p.lat !== null && p.lng !== null);
        if (!pts.length) return null;
        return {
          lat: pts.reduce((a, p) => a + p.lat!, 0) / pts.length,
          lng: pts.reduce((a, p) => a + p.lng!, 0) / pts.length,
        };
      };
      const demoCenter = isDemo ? centerOf(resultados) : null;
      if (isDemo) {
        // Visitante esperando na página: fica só quem interessa
        // (extractInstagram já zerou "site" que é apenas Instagram).
        if (cfg.onlyNoSite) resultados = resultados.filter((p) => !p.site);
        resultados = resultados.slice(0, 15);
      }

      // Enriquecimento do pool inteiro: WhatsApp + varredura de sites
      // (que também revela o @ no HTML) + perfis de Instagram.
      const igCap = Math.min(24, Math.max(8, Math.ceil(poolTarget / 4)));
      const enrichBatch = async (batch: NormalizedPlace[]) => {
        // Demo só-sem-site: não há site pra varrer e os contatos saem
        // mascarados, então a verificação só faria o visitante esperar.
        if (!batch.length || (isDemo && cfg.onlyNoSite)) return;
        const early = batch.filter((p) => p.instagram).slice(0, igCap);
        const earlyHandles = new Set(early.map((p) => p.instagram!.toLowerCase()));
        const igEarly = isDemo || !early.length ? null
          : Promise.race([enrichInstagram(early, igCap), sleep(40_000)]);
        await Promise.all([
          checkWhatsapps(batch, regionCode),
          scanWebsites(batch),
        ]);
        if (!isDemo) {
          await igEarly;
          const late = batch
            .filter((p) => p.instagram && !earlyHandles.has(p.instagram!.toLowerCase()))
            .slice(0, igCap);
          if (late.length) {
            await Promise.race([enrichInstagram(late, igCap), sleep(25_000)]);
          }
        }
      };

      await progress(45, "Analisando sites e Instagram");
      await enrichBatch(resultados);

      // Feed ao vivo: os melhores leads confirmados vão aparecendo.
      // Só sem site (padrão): quem tem site nunca entra — a expansão busca
      // vizinhos até completar a cota do plano com quem não tem site.
      const qualifies = (p: NormalizedPlace) =>
        cfg.onlyNoSite ? !p.site : leadTier(p, cfg.fallbackSiteOk) <= 1;
      const qualifiedNow = () =>
        resultados.filter(qualifies)
          .sort((a, b) => leadTier(a, cfg.fallbackSiteOk) - leadTier(b, cfg.fallbackSiteOk)
            || leadScore(b) - leadScore(a));
      const emitTop = (n: number) => {
        const top = qualifiedNow().slice(0, n);
        if (top.length) emitAchados(top, 60, cfg.onlyNoSite ? `${top.length} sem site até agora` : `${top.length} com Instagram${top.some((p) => !p.site) ? " e sem site" : ""}`);
      };
      emitTop(12);

      // Rodadas de expansão: se falta lead qualificado, re-busca com
      // viés num ponto ~raio km ao lado do centróide dos resultados —
      // "outra localidade próxima" sem saber o nome das cidades.
      const centroid = () => demoCenter ?? centerOf(resultados);
      // Direções alternadas (N, L, S, O) a cada rodada.
      const offsetKm = (c: { lat: number; lng: number }, km: number, dir: number) => {
        const dLat = km / 111;
        const dLng = km / (111 * Math.cos((c.lat * Math.PI) / 180));
        const dirs = [
          { la: dLat, ln: 0 }, { la: 0, ln: dLng },
          { la: -dLat, ln: 0 }, { la: 0, ln: -dLng },
        ];
        const d = dirs[dir % dirs.length];
        return { lat: c.lat + d.la, lng: c.lng + d.ln, radiusM: km * 1000 };
      };

      let expandRound = 0;
      // Só-sem-site descarta muita gente: garante pelo menos 3 rodadas de vizinhos.
      const maxRounds = cfg.onlyNoSite ? Math.max(3, cfg.expandRounds) : cfg.expandRounds;
      while (
        (isDemo ? cfg.onlyNoSite : cfg.smartFilter || cfg.onlyNoSite) && maxRounds > 0 &&
        qualifiedNow().length < planTarget && expandRound < maxRounds
      ) {
        const c = national ? { lat: -14, lng: -52 } : centroid();
        if (!c) break;
        if (national && cityCursor >= cidades.length) break;
        expandRound++;
        await progress(55 + expandRound * 8, national
          ? `Varrendo mais cidades (${expandRound}/${maxRounds})`
          : `Procurando vizinhos sem site (${expandRound}/${maxRounds})`);
        const bias = offsetKm(c, (isDemo ? DEMO_RADIUS_KM : cfg.expandRadiusKm) * (1 + Math.floor((expandRound - 1) / 4)), expandRound - 1);
        let extra: NormalizedPlace[];
        try {
          const r = await runProviders(bias, Math.max(1, Math.ceil(poolTarget / 40)));
          extra = r.resultados.filter((p) => !seen.has(keyOf(p)));
          for (const p of extra) seen.add(keyOf(p));
        } catch {
          break; // provedor fora na expansão — entrega o que tem
        }
        if (!extra.length) break;
        resultados.push(...extra);
        for (const p of extra) extractInstagram(p);
        await enrichBatch(extra);
        emitTop(12);
      }

      await progress(78, "Ordenando oportunidades");

      // Classificação final + ordenação: tier primeiro, score depois.
      for (const p of resultados) {
        const tier = leadTier(p, cfg.fallbackSiteOk);
        p.prioridade = prioridadeOf(tier);
      }
      resultados.sort((a, b) => {
        const ta = leadTier(a, cfg.fallbackSiteOk);
        const tb = leadTier(b, cfg.fallbackSiteOk);
        return ta - tb || leadScore(b) - leadScore(a);
      });
      // Só-sem-site: quem tem site sai da lista final. Sem a regra, quem
      // tem Insta+site bom desce pro fim e ainda entra se sobrar vaga.
      if (cfg.onlyNoSite) resultados = resultados.filter((p) => !p.site);
      if (resultados.length > planTarget) resultados = resultados.slice(0, planTarget);
      emitAchados(resultados.slice(0, 12), 92, "Leads qualificados");

      // Resultados que já são lead salvo: match por place_id.
      const placeIds = resultados.map((p) => p.id).filter((x): x is string => Boolean(x));
      if (!isDemo && placeIds.length) {
        const { data: existentes } = await db.from("leads")
          .select("id,place_id").eq("user_id", user.id).in("place_id", placeIds);
        const byPlace = new Map(
          (existentes ?? []).map((l) => [l.place_id as string, l.id as string]),
        );
        const leadIds = [...byPlace.values()];
        const comSite = new Set<string>();
        if (leadIds.length) {
          const { data: outs } = await db.from("lead_outputs")
            .select("lead_id").in("lead_id", leadIds).eq("tipo", "generate_site");
          for (const o of outs ?? []) {
            if (o.lead_id) comSite.add(o.lead_id as string);
          }
        }
        for (const p of resultados) {
          const lid = p.id ? byPlace.get(p.id) : undefined;
          if (lid) { p.leadId = lid; p.sitePronto = comSite.has(lid); }
        }
      }

      await progress(95, "Concluída");
      if (!isDemo) await settleAction(db, user.id, requestRef ?? "", "completed");

      if (isAdmin && resultados.length > 0) {
        await db.from("search_runs").upsert({
          query,
          provider: provedor,
          results: resultados,
          created_by: user.id,
          created_at: new Date().toISOString(),
        }, { onConflict: "query_norm" });
      }

      return json({
        resultados: isDemo ? resultados.slice(0, 12) : resultados,
        provedor,
        demo: isDemo || undefined,
        creditosCobrados: reservation.cost,
      });
    } catch (err) {
      if (!isDemo) await settleAction(db, user.id, requestRef ?? "", "refunded");
      throw err;
    }
  } catch (err) {
    await notifyError({
      ...notifyCtx,
      erro: err instanceof Error ? err.message : String(err),
    });
    return fail(err);
  }
}
