// Instagram via ScrapeCreators — fonte única (docs oficiais:
// /v1/instagram/profile e /v2/instagram/user/posts?trim=true).
// Duas keys com fallback e cache por handle no ig_cache (TTL 7 dias).

import { isRecord, serviceClient } from "./common.ts";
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

/** Perfil completo: bio, seguidores, foto, curtidas médias, wa.me da bio. */
export async function scProfile(handle: string): Promise<IgProfileData | null> {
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

  // wa.me nos links da bio — telefone real do estabelecimento.
  let whatsapp: string | null = null;
  for (const l of Array.isArray(u.bio_links) ? u.bio_links : []) {
    if (!isRecord(l)) continue;
    const url = asStr(l.url ?? l.lynx_url, 1200);
    const m = url?.match(/wa\.me\/(\d{10,15})/) ?? url?.match(/whatsapp\.com\/send\/?\?.*phone=(\d{10,15})/);
    if (m) { whatsapp = m[1]; break; }
  }

  return {
    seguidores: asNum(isRecord(u.edge_followed_by) ? u.edge_followed_by.count : null),
    posts: asNum(timeline?.count),
    curtidas: likes.length ? Math.round(likes.reduce((a, b) => a + b, 0) / likes.length) : null,
    foto: asStr(u.profile_pic_url_hd ?? u.profile_pic_url, 1200),
    bio: asStr(u.biography),
    verificado: u.is_verified === true,
    whatsapp,
    categoria: asStr(u.category_name, 120),
  };
}

/** Últimos posts (v2 oficial): imagens, vídeos e legendas pra gerar site. */
export async function scMedia(handle: string): Promise<IgMediaData | null> {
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
  // Título do card de vídeo = 1ª linha da legenda, mas NUNCA cortada no
  // meio da palavra: corta no fim de frase; se não houver, na última
  // palavra que couber (com reticências). Legendas que são só hashtag/
  // menção/link não viram título — o card fica com o rótulo genérico.
  const tituloDeLegenda = (cap: string | null): string | null => {
    if (!cap) return null;
    const line = cap.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
    if (!line || /^[#@\s]|^https?:/i.test(line)) return null;
    if (line.length <= 82) return line;
    const cut = line.slice(0, 82);
    const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("…"));
    if (stop >= 22) return cut.slice(0, stop + 1).trim();
    const space = cut.lastIndexOf(" ");
    return `${(space >= 28 ? cut.slice(0, space) : cut).trimEnd()}…`;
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

/** Perfil com cache: hit em 7d pula a chamada paga. */
export async function igProfileCached(handle: string): Promise<IgProfileData | null> {
  const hit = await igCacheGet<IgProfileData>(handle, "perfil");
  if (hit) return hit;
  const prof = await scProfile(handle);
  if (prof) await igCachePut(handle, "perfil", prof);
  return prof;
}

/** Mídia com cache: hit em 7d pula a chamada paga. */
export async function igMediaCached(handle: string): Promise<IgMediaData | null> {
  const hit = await igCacheGet<IgMediaData>(handle, "media");
  if (hit) return hit;
  const media = await scMedia(handle);
  if (media) await igCachePut(handle, "media", media);
  return media;
}
