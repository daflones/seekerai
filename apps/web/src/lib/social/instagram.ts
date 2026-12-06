import "server-only";

// Instagram via ScrapeCreators + cache no ig_cache (TTL 7d) — mesmo
// contrato da edge _shared/instagram.ts, rodando no servidor Next.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSecret } from "./ai";

const SC = "https://api.scrapecreators.com";
const CACHE_MS = 7 * 24 * 3600 * 1000;
const BUCKET = "site-assets";

/** Espelha uma foto do CDN do IG no nosso storage — URLs assinadas expiram. */
async function mirrorImage(
  admin: ReturnType<typeof createSupabaseAdminClient>, url: string, handle: string, idx: number,
): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const ct = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!res.ok || !ct.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 8 * 1024 * 1024) return null;
    const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
    const p = `ig/${handle}/${idx}.${ext}`;
    const { error } = await admin.storage.from(BUCKET)
      .upload(p, buf, { contentType: ct, upsert: true });
    if (error) return null;
    return admin.storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
  } catch { return null; }
}

export interface IgProfile {
  seguidores: number | null;
  seguindo?: number | null;
  posts: number | null;
  curtidas: number | null;
  foto: string | null;
  bio: string | null;
  verificado: boolean;
  categoria?: string | null;
}

export interface IgPostMetric {
  likes: number | null;
  comments: number | null;
  takenAt: string | null;
  isVideo: boolean;
  shortcode: string | null;
}

export interface IgMedia {
  images: string[];
  captions: string[];
  /** Métricas por post (mesma ordem das publicações retornadas). */
  posts: IgPostMetric[];
}

const rec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";
const str = (v: unknown, max = 600) => typeof v === "string" && v.trim() ? v.slice(0, max) : null;
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? v : null;
/** URL assinada do CDN do Instagram — expira em dias; nunca é um hit
 * válido de cache (só URLs espelhadas no site-assets são permanentes). */
const deadCdn = (v: unknown) => typeof v === "string" && /cdninstagram\.com|fbcdn\.net/.test(v);

async function scFetch(path: string): Promise<Record<string, unknown> | null> {
  const keys = [await getSecret("SCRAPECREATORS_API_KEY"), await getSecret("SCRAPECREATORS_API_KEY_2")]
    .filter((k): k is string => Boolean(k));
  if (!keys.length) { console.warn("[ig] scFetch: SCRAPECREATORS_API_KEY ausente no ambiente"); return null; }
  for (const key of keys) {
    const res = await fetch(`${SC}${path}`, {
      headers: { "x-api-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    }).catch((e) => { console.warn("[ig] scFetch erro de rede:", String(e).slice(0, 160)); return null; });
    if (res?.ok) return await res.json().catch(() => null);
    console.warn("[ig] scFetch HTTP", res?.status, path.slice(0, 60));
  }
  return null;
}

export function igHandle(v: string | null | undefined): string {
  return String(v ?? "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?].*$/, "").replace(/^@/, "").trim().toLowerCase();
}

export async function igProfile(handle: string): Promise<IgProfile | null> {
  const h = igHandle(handle);
  if (!h) return null;
  const admin = createSupabaseAdminClient();
  let hit: { perfil: unknown; perfil_at: unknown } | null = null;
  try {
    const r = await admin.from("ig_cache").select("perfil, perfil_at")
      .eq("handle", h).maybeSingle();
    hit = r.data;
  } catch { /* cache miss */ }
  // Cache só vale se a foto já é um espelho permanente — URL de CDN viva
  // hoje morre amanhã; tratar como expirada força re-coleta + espelho.
  if (hit?.perfil && Date.now() - Date.parse(String(hit.perfil_at)) < CACHE_MS
      && !deadCdn((hit.perfil as IgProfile).foto)) {
    return hit.perfil as IgProfile;
  }
  const d = await scFetch(`/v1/instagram/profile?handle=${encodeURIComponent(h)}`);
  const data = rec(d?.data) ? d.data : null;
  const u = rec(data?.user) ? data.user : null;
  if (!u) return (hit?.perfil as IgProfile) ?? null;
  const timeline = rec(u.edge_owner_to_timeline_media) ? u.edge_owner_to_timeline_media : null;
  const rawFoto = str(u.profile_pic_url_hd ?? u.profile_pic_url, 1200);
  const foto = rawFoto ? (await mirrorImage(admin, rawFoto, h, -1)) ?? rawFoto : null;
  const perfil: IgProfile = {
    seguidores: num(rec(u.edge_followed_by) ? u.edge_followed_by.count : null),
    seguindo: num(rec(u.edge_follow) ? u.edge_follow.count : null),
    posts: num(timeline?.count),
    curtidas: null,
    foto,
    bio: str(u.biography),
    verificado: u.is_verified === true,
    categoria: str(u.category_name, 120),
  };
  await admin.from("ig_cache").upsert({
    handle: h, perfil, perfil_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).then(() => {}, () => {});
  return perfil;
}

export async function igMedia(handle: string): Promise<IgMedia | null> {
  const h = igHandle(handle);
  if (!h) return null;
  const admin = createSupabaseAdminClient();
  let hit: { media: unknown; media_at: unknown } | null = null;
  try {
    const r = await admin.from("ig_cache").select("media, media_at")
      .eq("handle", h).maybeSingle();
    hit = r.data;
  } catch { /* cache miss */ }
  if (hit?.media && Date.now() - Date.parse(String(hit.media_at)) < CACHE_MS
      && !(hit.media as IgMedia).images?.some(deadCdn)) {
    return hit.media as IgMedia;
  }
  const d = await scFetch(`/v1/instagram/user/posts?handle=${encodeURIComponent(h)}`);
  const raw = Array.isArray(d?.posts) ? d.posts : [];
  const nodes = raw.map((p) => (rec(p) && rec(p.node) ? p.node : p)).filter(rec);
  if (!nodes.length) {
    // Scrape falhou (sem chave/rate limit) — serve o cache mesmo expirado.
    return (hit?.media as IgMedia) ?? null;
  }
  const media: IgMedia = { images: [], captions: [], posts: [] };
  const push = (v: unknown) => {
    const u = str(v, 1200);
    if (u?.startsWith("http") && media.images.length < 10 && !media.images.includes(u)) media.images.push(u);
  };
  for (const n of nodes) {
    const likes = rec(n.edge_media_preview_like) ? num(n.edge_media_preview_like.count) : null;
    const comments = num(n.comment_count)
      ?? (rec(n.edge_media_preview_comment) ? num(n.edge_media_preview_comment.count) : null);
    const ts = num(n.taken_at_timestamp);
    media.posts.push({
      likes, comments, isVideo: n.is_video === true,
      takenAt: ts ? new Date(ts * 1000).toISOString().slice(0, 10)
        : (str(n.created_at, 30) ?? null),
      shortcode: str(n.shortcode, 40),
    });
    const caps = rec(n.edge_media_to_caption) && Array.isArray(n.edge_media_to_caption.edges)
      ? n.edge_media_to_caption.edges : [];
    const cap = caps.length && rec(caps[0]) && rec(caps[0].node) ? str(caps[0].node.text) : null;
    if (cap) media.captions.push(cap);
    const kids = rec(n.edge_sidecar_to_children) && Array.isArray(n.edge_sidecar_to_children.edges)
      ? n.edge_sidecar_to_children.edges : [];
    if (kids.length) for (const k of kids) push(rec(k) && rec(k.node) ? k.node.display_url : null);
    else push(n.display_url ?? n.thumbnail_src);
  }
  media.captions = media.captions.slice(0, 10);
  // URLs do CDN expiram em dias — espelha tudo no nosso bucket.
  const preMirror = media.images.length;
  media.images = (await Promise.all(
    media.images.map((u, i) => mirrorImage(admin, u, h, i)),
  )).filter((u): u is string => Boolean(u));
  if (preMirror && !media.images.length) {
    console.warn(`[ig] mirrorImage falhou para ${preMirror} URLs (@${h}) — possível bloqueio de egress ao CDN do Instagram ou storage`);
  }
  if (!media.images.length && !media.captions.length) {
    return (hit?.media as IgMedia) ?? null;
  }
  await admin.from("ig_cache").upsert({
    handle: h, media, media_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).then(() => {}, () => {});
  return media;
}
