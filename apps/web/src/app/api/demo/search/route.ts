import { NextResponse, type NextRequest } from "next/server";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { allowedOrigin } from "@/lib/auth/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabasePublicConfig } from "@/lib/auth/config";
import { signPhotoRef } from "@/lib/demo-photo";
import { intlLeadsForQuery, type IntlDemoLead } from "@/lib/demo-intl";
import type { Lang } from "@/lib/i18n/shared";
import { liveDemoSearch } from "@/lib/demo-live";
import { countryOfCity } from "@/lib/geo/search-place";
import { findCity, loadBrCities } from "@/lib/geo/br-cities";

// Demo da landing/explorar, sempre com contatos mascarados.
// - Brasil: leads REAIS já salvos no banco, sem API externa.
// - Fora do Brasil: o banco não tem cobertura, então a busca vai de verdade
//   ao mapa (gen-service em modo demo), no país da cidade digitada.
// 3 buscas por visitante (cookie HMAC) + cap por IP/dia limitam abuso.
const MAX_BUSCAS = 3;
const COOKIE = "seeker_demo";
const SAMPLE_QUERY = "barbearia em São Paulo, SP";

const secret = () =>
  process.env.AUTH_RATE_LIMIT_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const bodySchema = z.object({
  query: z.string().trim().min(2).max(200),
  regionCode: z.string().regex(/^[A-Za-z]{2}$/).default("BR"),
  /** Nicho canônico (PT) e cidade separados — sem eles, saem da query. */
  niche: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().max(80).optional(),
  /** País escolhido na lista: vale mais que o deduzido pela cidade. */
  countryPicked: z.boolean().default(false),
});

// Cookie "3.busca" assinado — evita reset por F5/devtools casual.
function readCount(req: NextRequest): number {
  const raw = req.cookies.get(COOKIE)?.value ?? "";
  const [n, sig] = raw.split(".");
  const num = Number(n);
  if (!Number.isInteger(num) || num < 0 || num > MAX_BUSCAS) return 0;
  const expect = createHmac("sha256", secret())
    .update(`seeker-demo:${num}`).digest("hex").slice(0, 16);
  return sig === expect ? num : 0;
}

function cookieHeader(n: number): string {
  const sig = createHmac("sha256", secret())
    .update(`seeker-demo:${n}`).digest("hex").slice(0, 16);
  return `${COOKIE}=${n}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`;
}

// Cap por IP/dia — o cookie segura o visitante casual; este segura quem
// limpa cookie de propósito. Sem proxy confiável conta um bucket global.
async function ipCap(admin: ReturnType<typeof createSupabaseAdminClient>, headers: Headers) {
  const ip = process.env.TRUST_PROXY_HEADERS === "true"
    ? headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || "unknown"
    : "shared";
  const key = createHmac("sha256", secret())
    .update(`auth:demo-search:ip:${ip}`).digest("hex");
  const { data } = await admin.rpc("check_auth_rate_limit", {
    p_key: key, p_limit: ip === "shared" ? 40 : 12, p_window_seconds: 86_400,
  });
  return data ? Boolean(data[0]?.allowed) : true; // rate limit indisponível não derruba a demo
}

interface RawPlace {
  id: string | null;
  /** lead_id interno — só pra resolver foto de site gerado; nunca sai no JSON. */
  leadId?: string | null;
  nome: string | null; cidade: string | null; bairro: string | null; uf: string | null;
  categoria: string | null; avaliacao: number | null; totalAvaliacoes: number | null;
  site: string | null; telefone: string | null; whatsapp: boolean | null;
  instagram: string | null; imagem: string | null; siteCheck?: { estado?: string } | null;
}

// Fotos da demo — tudo que já está no NOSSO banco/storage, sem API
// externa: (1) URL do bucket lead-photos já salva no lead, (2) imagem
// real do site gerado pro lead (site-assets), (3) foto persistida por
// place_id em lead-photos (HEAD no nosso storage), (4) ref gphoto:
// (o proxy /api/demo/foto resolve — degrada pro avatar se a API cair).
const PHOTO_BUCKET = "lead-photos";

// Lote de leads recentes da demo — o mesmo para todo visitante; reconsultar
// 200 linhas a cada busca de demonstração era desperdício. Cache em memória.
let leadPoolCache: { at: number; rows: LeadRow[] } | null = null;
async function recentLeadPool(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<LeadRow[]> {
  if (leadPoolCache && Date.now() - leadPoolCache.at < 10 * 60_000) return leadPoolCache.rows;
  const { data } = await admin.from("leads").select(LEAD_COLS)
    .order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as unknown as LeadRow[];
  if (rows.length) leadPoolCache = { at: Date.now(), rows };
  return rows;
}

// Resultado do HEAD no Storage por place_id (até 3 requisições por foto).
const photoCache = new Map<string, { at: number; url: string | null }>();

async function storedPhotoUrl(placeId: string | null): Promise<string | null> {
  if (!placeId) return null;
  const hit = photoCache.get(placeId);
  if (hit && Date.now() - hit.at < 60 * 60_000) return hit.url;
  const url = await probeStoredPhoto(placeId);
  if (photoCache.size > 5000) photoCache.clear();
  photoCache.set(placeId, { at: Date.now(), url });
  return url;
}

async function probeStoredPhoto(placeId: string): Promise<string | null> {
  const config = supabasePublicConfig();
  if (!config) return null;
  for (const ext of ["jpg", "webp", "png"]) {
    const url = `${config.url}/storage/v1/object/public/${PHOTO_BUCKET}/${placeId}.${ext}`;
    try {
      const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(3_000) });
      if (res.ok) return url;
    } catch { /* tenta a próxima extensão */ }
  }
  return null;
}

// Primeira imagem do site gerado — URLs do bucket site-assets são estáveis.
const siteImage = (config: unknown): string | null =>
  JSON.stringify(config ?? {}).match(/https:\/\/[^"'\s)]*\/site-assets\/[^"'\s)]+/)?.[0] ?? null;

async function resolvePhotos(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  places: RawPlace[],
) {
  const leadIds = places.map((p) => p.leadId).filter(Boolean) as string[];
  const siteImg = new Map<string, string>();
  if (leadIds.length) {
    const { data } = await admin.from("sites").select("lead_id,config")
      .in("lead_id", leadIds).limit(30);
    for (const s of data ?? []) {
      const url = siteImage(s.config);
      if (url && s.lead_id && !siteImg.has(s.lead_id)) siteImg.set(s.lead_id, url);
    }
  }
  await Promise.all(places.map(async (p) => {
    if (p.imagem?.startsWith("gphoto:") || p.imagem?.includes(`/${PHOTO_BUCKET}/`)) return;
    const stored = await storedPhotoUrl(p.id);
    if (stored) { p.imagem = stored; return; }
    const siteUrl = p.leadId ? siteImg.get(p.leadId) : null;
    if (siteUrl) { p.imagem = siteUrl; return; }
    // lh3.googleusercontent expira e vira 403/400 — cai direto pro avatar
    // em vez de renderizar um <img> quebrado.
    if (p.imagem && /googleusercontent\.com/.test(p.imagem)) p.imagem = null;
  }));
}

const queryWords = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !/^(de|da|do|em|com|para|the|and|for)$/i.test(w));

const norm = (s: string | null) => (s ?? "")
  .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface LeadRow {
  id: string; place_id: string | null; nome: string | null; cidade: string | null;
  bairro: string | null; uf: string | null; categoria: string | null;
  avaliacao: number | null; total_avaliacoes: number | null;
  site: string | null; telefone: string | null; whatsapp: string | null;
  instagram: string | null; imagem: string | null;
  siteCheck: { estado?: string } | null;
}

const LEAD_COLS =
  "id,place_id,nome,cidade,bairro,uf,categoria,avaliacao,total_avaliacoes,site,telefone,whatsapp,instagram,imagem,siteCheck:dados->siteCheck";

const leadToPlace = (l: LeadRow): RawPlace => ({
  id: l.place_id,
  leadId: l.id,
  nome: l.nome, cidade: l.cidade, bairro: l.bairro, uf: l.uf,
  categoria: l.categoria,
  avaliacao: l.avaliacao, totalAvaliacoes: l.total_avaliacoes,
  site: l.site, telefone: l.telefone,
  whatsapp: l.whatsapp === "sim" || Boolean(l.telefone),
  instagram: l.instagram,
  imagem: typeof l.imagem === "string" && l.imagem.length <= 800 ? l.imagem : null,
  siteCheck: l.siteCheck ?? null,
});

// Busca da demo = leads REAIS já salvos no banco, filtrados pelo nicho
// (categoria/nome) e priorizando a cidade escolhida. Zero API externa —
// se o nicho ainda tem poucos leads, completa com os mais recentes.
async function leadsForQuery(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  query: string,
): Promise<RawPlace[]> {
  const [nicheRaw, ...cityParts] = query.split(/\s+em\s+/i);
  const cityWords = queryWords(cityParts.join(" ").replace(/,\s*[A-Za-z]{2}$/, ""));
  const nicheWords = queryWords(nicheRaw);

  const data = await recentLeadPool(admin);
  // Estabelecimento salvo por usuários diferentes vira linhas distintas —
  // a demo mostra cada negócio uma vez só.
  const seenBiz = new Set<string>();
  const pool = ((data ?? []) as LeadRow[]).filter((r) => {
    const k = r.place_id ?? norm(`${r.nome}|${r.cidade}`);
    if (!k || seenBiz.has(k)) return false;
    seenBiz.add(k);
    return true;
  });

  // Nicho: palavras da busca contra categoria+nome (normalizado sem acento).
  // "salão de beleza" casa "salao de beleza" e vice-versa.
  const rows = nicheWords.length
    ? pool.filter((r) => {
      const hay = norm(`${r.categoria ?? ""} ${r.nome ?? ""}`);
      return nicheWords.some((w) => hay.includes(w.toLowerCase()));
    })
    : pool;
  // Nicho sem cobertura ainda — mostra os leads mais recentes da base.
  if (rows.length < 9) {
    const seen = new Set(rows.map((r) => r.place_id ?? r.nome));
    for (const r of pool) {
      if (rows.length >= 9) break;
      const k = r.place_id ?? r.nome;
      if (k && !seen.has(k)) { seen.add(k); rows.push(r); }
    }
  }

  const cityMatch = (r: LeadRow) =>
    cityWords.length > 0 && cityWords.every((w) => norm(r.cidade).includes(w.toLowerCase()));
  const nicheScore = (r: LeadRow) => {
    const hay = norm(`${r.categoria ?? ""} ${r.nome ?? ""}`);
    return nicheWords.reduce((n, w) => n + (hay.includes(w.toLowerCase()) ? 1 : 0), 0);
  };
  rows.sort((a, b) => {
    const niche = nicheScore(b) - nicheScore(a);
    if (niche) return niche;
    const city = Number(cityMatch(b)) - Number(cityMatch(a));
    if (city) return city;
    return (b.avaliacao ?? 0) - (a.avaliacao ?? 0);
  });
  return rows.slice(0, 9).map(leadToPlace);
}

// Nome, bairro e avaliação ficam de verdade (prova social). Tudo que é
// contato sai mascarado — o visitante vê que existe, não o valor.
function sanitize(p: RawPlace) {
  const digits = (p.telefone ?? "").replace(/\D/g, "");
  const ig = (p.instagram ?? "").replace(/^@/, "");
  const estado = p.siteCheck?.estado ?? null;
  const score = Math.min(99, Math.max(40, Math.round(
    35 + (p.whatsapp || p.telefone ? 18 : 0) +
    (!p.site ? 28 : estado === "fora" ? 24 : estado === "desatualizado" ? 18 : estado === "ok" ? 8 : 0) +
    Math.min(15, (p.avaliacao ?? 0) * 3) + Math.min(8, (p.totalAvaliacoes ?? 0) / 40),
  )));
  // Foto real do estabelecimento: referências gphoto: saem assinadas
  // pelo proxy da demo; URLs diretas (Apify/Serper) vão como estão.
  const gref = p.imagem?.startsWith("gphoto:") ? p.imagem.slice(7) : null;
  const foto = gref
    ? `/api/demo/foto?ref=${encodeURIComponent(gref)}&sig=${signPhotoRef(gref)}`
    : (p.imagem && /^https:\/\//.test(p.imagem) ? p.imagem : null);
  return {
    nome: p.nome, cidade: p.cidade, bairro: p.bairro, uf: p.uf,
    categoria: p.categoria, avaliacao: p.avaliacao, totalAvaliacoes: p.totalAvaliacoes,
    semSite: !p.site, siteEstado: estado, foto,
    whatsapp: Boolean(p.whatsapp || p.telefone)
      ? (digits.length >= 8 ? `${digits.slice(0, 4)} ••••-••••` : "••••-••••") : null,
    instagram: ig ? `@${ig.slice(0, 1)}••••` : null,
    score,
  };
}

// Locale do visitante — cookie sk_locale ("en-US") setado pelo middleware.
// Visitantes fora do BR veem a demo localizada (leads ilustrativos + sites em inglês).
function reqLang(request: NextRequest): Lang {
  const raw = request.cookies.get("sk_locale")?.value ?? "pt-BR";
  const lang = raw.split("-")[0] as Lang;
  return (["pt", "en", "es", "fr", "de", "it"] as Lang[]).includes(lang) ? lang : "en";
}

const intlToPlace = (l: IntlDemoLead): RawPlace => ({
  id: null, leadId: null,
  nome: l.nome, cidade: l.cidade, bairro: l.bairro, uf: l.uf,
  categoria: l.categoria,
  avaliacao: l.avaliacao, totalAvaliacoes: l.totalAvaliacoes,
  site: l.siteEstado ? "https://seekerai.digital" : null,
  telefone: l.whatsapp ? "+15550100123" : null,
  whatsapp: l.whatsapp,
  instagram: l.instagram,
  imagem: null,
  siteCheck: l.siteEstado ? { estado: l.siteEstado } : null,
});

async function randomSite(admin: ReturnType<typeof createSupabaseAdminClient>, intl = false) {
  let q = admin.from("sites").select("slug,nome").eq("publicado", true).limit(60);
  q = intl
    ? q.filter("config->>lang", "eq", "en")
    : q.or("config->>lang.is.null,config->>lang.eq.pt");
  const { data } = await q;
  const list = data ?? [];
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}

/** País da busca: município brasileiro primeiro pra quem está no Brasil;
 *  depois a base mundial; sem reconhecer a cidade, o país do visitante. */
async function demoCountry(city: string, visitor: string): Promise<string> {
  try {
    if (visitor === "BR" && (!city || findCity(await loadBrCities(), city))) return "BR";
    return (await countryOfCity(city)) ?? visitor;
  } catch { return visitor; }
}

async function respond(leads: RawPlace[], restante: number, site: unknown, extra: Record<string, unknown> = {}) {
  return NextResponse.json(
    { leads: leads.map(sanitize), site, restante, ...extra },
    { headers: { "Set-Cookie": cookieHeader(MAX_BUSCAS - restante), "Cache-Control": "no-store" } },
  );
}

// GET = amostra grátis (não consome cota): a primeira dobra da landing
// já abre mostrando resultados reais.
export async function GET(request: NextRequest) {
  const lang = reqLang(request);
  const tag = request.cookies.get("sk_locale")?.value;
  const region = tag ? (tag.split("-")[1] ?? "").toUpperCase()
    : (request.headers.get("cf-ipcountry") ?? "BR").toUpperCase();
  const intl = Boolean(region) && region !== "BR";
  const admin = createSupabaseAdminClient();
  if (intl) {
    const sample = intlLeadsForQuery(lang === "pt" ? "en" : lang, "Barbearias").map(intlToPlace);
    const site = await randomSite(admin, true).catch(() => null);
    // Negócios fictícios: a tela precisa dizer que são exemplos.
    return respond(sample, MAX_BUSCAS - readCount(request), site, { exemplo: true });
  }
  const sample = await leadsForQuery(admin, SAMPLE_QUERY).catch(() => null);
  const site = await randomSite(admin).catch(() => null);
  if (!sample?.length) return NextResponse.json({ error: "Indisponível." }, { status: 500 });
  await resolvePhotos(admin, sample);
  return respond(sample, MAX_BUSCAS - readCount(request), site);
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Revise os campos." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const usado = readCount(request);
  if (usado >= MAX_BUSCAS || !(await ipCap(admin, request.headers))) {
    return NextResponse.json({ limit: true, restante: 0 }, { status: 403 });
  }
  const { query, countryPicked } = parsed.data;
  const [nicheText, ...cityParts] = query.split(/\s+em\s+/i);
  const niche = parsed.data.niche ?? nicheText;
  const city = parsed.data.city ?? cityParts.join(" em ");
  const visitorBr = parsed.data.regionCode.toUpperCase() === "BR";
  const region = countryPicked ? parsed.data.regionCode.toUpperCase()
    : await demoCountry(city, parsed.data.regionCode.toUpperCase());

  // Visitante brasileiro buscando no Brasil usa o banco; o resto vai ao mapa.
  const live = !(visitorBr && region === "BR");
  const found = live
    ? await liveDemoSearch({ niche, city, region }).catch((err) => {
      console.error("[demo-search] busca ao vivo falhou:", err instanceof Error ? err.message : err);
      return null;
    })
    : await leadsForQuery(admin, query).catch(() => null);
  if (!found) {
    return NextResponse.json({ error: "Busca indisponível agora. Tente mais tarde." }, { status: 500 });
  }
  const site = await randomSite(admin, !visitorBr).catch(() => null);
  if (!live) await resolvePhotos(admin, found);
  const restante = MAX_BUSCAS - usado - 1;
  return respond(found, restante, site, { pais: region });
}
