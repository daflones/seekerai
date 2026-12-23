// Instagram: mídias saem do scraper próprio, com o ScrapeCreators de reserva.
// O perfil faz o contrário, porque só o ScrapeCreators traz a média de curtidas
// que a busca usa em filtro e ordenação.
// ScrapeCreators (docs oficiais): /v1/instagram/profile e
// /v2/instagram/user/posts?trim=true, duas keys com fallback.
// Cache por handle no ig_cache (TTL 7 dias).

import { isRecord, serviceClient } from "./common.ts";
import { instagramScraper } from "./instagram-scraper.ts";
import { getSecret } from "./secrets.ts";

const SC = "https://api.scrapecreators.com";
const CACHE_MS = 7 * 24 * 3600 * 1000;

export interface IgProfileData {
  seguidores: number | null;
  posts: number | null;
  curtidas: number | null;
  foto: string | null;
  bio: string | null;
  verificado: boolean;
  /** wa.me extraído do link na bio — telefone real do dono. */
  whatsapp?: string | null;
  categoria?: string | null;
}

export interface IgMediaData {
  images: string[];
  videos: { src: string; titulo: string }[];
  captions: string[];
}

function asStr(v: unknown, max = 600): string | null {
  return typeof v === "string" && v.trim() ? v.slice(0, max) : null;
}
function asNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

async function scFetch(path: string): Promise<Record<string, unknown> | null> {
  const keys = [
    await getSecret("SCRAPECREATORS_API_KEY"),
    await getSecret("SCRAPECREATORS_API_KEY_2"),
  ].filter((k): k is string => Boolean(k));
  for (const key of keys) {
    const res = await fetch(`${SC}${path}`, {
      headers: { "x-api-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (res?.ok) return await res.json().catch(() => null);
    // 402 = sem crédito → tenta a próxima key; demais erros também
    console.error("[ig-sc] falhou:", path.slice(0, 60), res?.status ?? "net");
  }
  return null;
}

/** wa.me nos links da bio — telefone real do estabelecimento. */
function whatsappFromLinks(links: unknown[]): string | null {
  for (const link of links) {
    const url = asStr(link, 1200);
    const m = url?.match(/wa\.me\/+(\d{10,15})/) ?? url?.match(/whatsapp\.com\/send\/?\?.*phone=(\d{10,15})/);
    if (m) return m[1];
  }
  return null;
}

/** Perfil completo: bio, seguidores, foto, curtidas médias, wa.me da bio. */
async function scProfile(handle: string): Promise<IgProfileData | null> {
  const d = await scFetch(`/v1/instagram/profile?handle=${encodeURIComponent(handle)}`);
  const data = isRecord(d?.data) ? d.data : null;
  const u = isRecord(data?.user) ? data.user : null;
  if (!u) return null;

  const timeline = isRecord(u.edge_owner_to_timeline_media) ? u.edge_owner_to_timeline_media : null;
  const edges = Array.isArray(timeline?.edges) ? timeline.edges : [];
  const likes = edges
    .map((e) => {
      const n = isRecord(e) && isRecord(e.node) ? e.node : null;
      if (!n) return null;
      const like = isRecord(n.edge_media_preview_like) ? n.edge_media_preview_like.count
        : isRecord(n.edge_liked_by) ? n.edge_liked_by.count
        : isRecord(n.edge_media_preview) ? n.edge_media_preview.count : null;
      return asNum(like);
    })
    .filter((n): n is number => n !== null);

  const links = (Array.isArray(u.bio_links) ? u.bio_links : [])
    .map((l) => (isRecord(l) ? l.url ?? l.lynx_url : null));

  return {
    seguidores: asNum(isRecord(u.edge_followed_by) ? u.edge_followed_by.count : null),
    posts: asNum(timeline?.count),
    curtidas: likes.length ? Math.round(likes.reduce((a, b) => a + b, 0) / likes.length) : null,
    foto: asStr(u.profile_pic_url_hd ?? u.profile_pic_url, 1200),
    bio: asStr(u.biography),
    verificado: u.is_verified === true,
    whatsapp: whatsappFromLinks(links),
    categoria: asStr(u.category_name, 120),
  };
}

/** Reserva do perfil: mesmo formato, sem curtidas e categoria. */
async function ownProfile(handle: string): Promise<IgProfileData | null> {
  const d = await instagramScraper("/profile", handle);
  if (!d) return null;
  return {
    seguidores: asNum(d.followers),
    posts: asNum(d.posts),
    curtidas: null,
    foto: asStr(d.profilePic, 1200),
    bio: asStr(d.biography),
    verificado: d.isVerified === true,
    whatsapp: whatsappFromLinks(Array.isArray(d.links) ? d.links : []),
    categoria: null,
  };
}

// Título do card de vídeo = 1ª linha da legenda, mas NUNCA cortada no
// meio da palavra: corta no fim de frase; se não houver, na última
// palavra que couber (com reticências). Legendas que são só hashtag/
// menção/link não viram título — o card fica com o rótulo genérico.
function tituloDeLegenda(cap: string | null): string | null {
  if (!cap) return null;
  const line = cap.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  if (!line || /^[#@\s]|^https?:/i.test(line)) return null;
  if (line.length <= 82) return line;
  const cut = line.slice(0, 82);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("…"));
  if (stop >= 22) return cut.slice(0, stop + 1).trim();
  const space = cut.lastIndexOf(" ");
  return `${(space >= 28 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Mídias pelo scraper próprio. Conta privada volta vazia, sem gastar a reserva. */
async function ownMedia(handle: string): Promise<IgMediaData | null> {
  const d = await instagramScraper("/media", handle);
  if (!d) return null;
  const strings = (v: unknown, max: number) =>
    (Array.isArray(v) ? v : []).map((x) => asStr(x, max)).filter((x): x is string => x !== null);
  const media: IgMediaData = {
    images: strings(d.images, 1200),
    videos: (Array.isArray(d.videos) ? d.videos : []).flatMap((v) => {
      const src = isRecord(v) ? asStr(v.url, 1500) : null;
      return src && isRecord(v) ? [{ src, titulo: tituloDeLegenda(asStr(v.caption)) ?? "Reel" }] : [];
    }),
    captions: strings(d.captions, 600),
  };
  return d.isPrivate === true || media.images.length || media.videos.length ? media : null;
}

/** Mídias frescas, sem olhar o cache. */
export async function igMediaFresh(handle: string): Promise<IgMediaData | null> {
  return await ownMedia(handle) ?? await scMedia(handle);
}

/** Últimos posts (v2 oficial): imagens, vídeos e legendas pra gerar site. */
async function scMedia(handle: string): Promise<IgMediaData | null> {
  const d = await scFetch(`/v2/instagram/user/posts?handle=${encodeURIComponent(handle)}&trim=true`);
  const raw = Array.isArray(d?.items) ? d.items : [];
  const nodes = raw.filter(isRecord);
  if (!nodes.length) return null;

  const media: IgMediaData = { images: [], videos: [], captions: [] };
  const pushImg = (v: unknown) => {
    const u = asStr(v, 1200);
    if (u?.startsWith("http") && media.images.length < 10 && !media.images.includes(u)) {
      media.images.push(u);
    }
  };
  // Reels candidatos entram todos — o corte pros 5 finais prefere os que
  // têm legenda aproveitável (título limpo) em vez de "Reel" genérico.
  const vidsAll: { src: string; titulo: string; comTitulo: boolean }[] = [];
  const pushVid = (v: unknown, titulo: string) => {
    const u = asStr(v, 1500);
    if (u?.startsWith("http") && !vidsAll.some((x) => x.src === u)) {
      vidsAll.push({ src: u, titulo, comTitulo: titulo !== "Reel" });
    }
  };
  for (const n of nodes) {
    // v2: caption é objeto {text}; v1-era trazia edge_media_to_caption.
    const capObj = isRecord(n.caption) ? n.caption : null;
    const cap = asStr(capObj?.text ?? n.caption, 600);
    if (cap) media.captions.push(cap);
    const titulo = tituloDeLegenda(cap) ?? "Reel";
    const mediaType = asNum(n.media_type);
    // Carousel: filhos em carousel_media[] com display_uri/video_url próprios.
    const kids = Array.isArray(n.carousel_media) ? n.carousel_media.filter(isRecord) : [];
    if (kids.length) {
      for (const k of kids) {
        pushImg(k.display_uri ?? k.thumbnail_url);
        if (asNum(k.media_type) === 2 || asStr(k.media_type, 10) === "2" || k.video_url) {
          pushVid(k.video_url, titulo);
        }
      }
    } else if (mediaType === 2 || asStr(n.product_type, 20) === "clips" || n.video_url) {
      pushVid(n.video_url, titulo);
      pushImg(n.display_uri ?? n.thumbnail_url);
    } else {
      pushImg(n.display_uri ?? n.thumbnail_url ?? n.image_url);
    }
  }
  media.videos = vidsAll
    .sort((a, b) => Number(b.comTitulo) - Number(a.comTitulo))
    .slice(0, 5)
    .map(({ src, titulo }) => ({ src, titulo }));
  media.captions = media.captions.slice(0, 12);
  return media.images.length || media.videos.length || media.captions.length ? media : null;
}

// ── Cache por handle ──────────────────────────────────────────

const LINK_SLACK_MS = 3 * 3600 * 1000;

/** Links do Instagram trazem o vencimento em `oe` (segundos, em hexadecimal). */
function igLinkExpired(url: string, now = Date.now()): boolean {
  const oe = /[?&]oe=([0-9a-f]{8})\b/i.exec(url)?.[1];
  return oe !== undefined && parseInt(oe, 16) * 1000 < now + LINK_SLACK_MS;
}

/** O app web grava no mesmo cache mídias sem vídeos: aqui elas não servem. */
function usableMedia(media: IgMediaData): boolean {
  return Array.isArray(media.videos) && Array.isArray(media.images)
    && ![...media.images, ...media.videos.map((v) => v.src)].some((url) => igLinkExpired(url));
}

export async function igCacheGet<T>(handle: string, part: "perfil" | "media"): Promise<T | null> {
  try {
    const { data } = await serviceClient()
      .from("ig_cache").select(`${part}, ${part}_at`)
      .eq("handle", handle.toLowerCase()).maybeSingle();
    const row = data as Record<string, unknown> | null;
    const at = row?.[`${part}_at`] ? Date.parse(String(row[`${part}_at`])) : 0;
    if (row?.[part] && Date.now() - at < CACHE_MS) return row[part] as T;
  } catch { /* cache miss vira scrape */ }
  return null;
}

export async function igCachePut(handle: string, part: "perfil" | "media", value: unknown): Promise<void> {
  try {
    await serviceClient().from("ig_cache").upsert({
      handle: handle.toLowerCase(),
      [part]: value,
      [`${part}_at`]: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  } catch { /* cache é best-effort */ }
}

/** Perfil com cache: hit em 7d pula a consulta. */
export async function igProfileCached(handle: string): Promise<IgProfileData | null> {
  const hit = await igCacheGet<IgProfileData>(handle, "perfil");
  if (hit) return hit;
  const prof = await scProfile(handle) ?? await ownProfile(handle);
  if (prof) await igCachePut(handle, "perfil", prof);
  return prof;
}

/** Mídia com cache: hit em 7d pula a consulta, se os links ainda valem. */
export async function igMediaCached(handle: string): Promise<IgMediaData | null> {
  const hit = await igCacheGet<IgMediaData>(handle, "media");
  if (hit && usableMedia(hit)) return hit;
  const media = await igMediaFresh(handle);
  if (media) await igCachePut(handle, "media", media);
  return media;
}
