// Backfill: re-coleta handles do ig_cache cujas URLs são do CDN do
// Instagram (assinadas, expiradas) e espelha TUDO no bucket site-assets —
// miniaturas e avatares passam a ser permanentes. Mesma lógica de
// igProfile/igMedia (src/lib/social/instagram.ts), standalone.
//
// Uso: node scripts/backfill-ig-mirror.mjs [--limit N] [--only h1,h2]
// Custo: 1-2 chamadas ScrapeCreators por handle afetado.

import fs from "node:fs";

const env = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const get = (k) => env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]?.trim();
const SB = get("NEXT_PUBLIC_SUPABASE_URL");
const KEY = get("SUPABASE_SERVICE_ROLE_KEY") || get("SUPABASE_SECRET_KEY");
const SC_KEYS = [get("SCRAPECREATORS_API_KEY"), get("SCRAPECREATORS_API_KEY_2")].filter(Boolean);
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const BUCKET = "site-assets";
const deadCdn = (u) => typeof u === "string" && /cdninstagram\.com|fbcdn\.net/.test(u);

const args = process.argv.slice(2);
const LIMIT = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : Infinity;
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;

async function sb(path, init) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { headers: H, ...init });
  if (!r.ok) throw new Error(`sb ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return init?.method === "PATCH" ? null : r.json();
}

async function scFetch(path) {
  for (const key of SC_KEYS) {
    const r = await fetch(`https://api.scrapecreators.com${path}`, {
      headers: { "x-api-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (r?.ok) return r.json().catch(() => null);
  }
  return null;
}

async function mirror(url, handle, idx) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const ct = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!res.ok || !ct.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 8 * 1024 * 1024) return null;
    const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
    const p = `ig/${handle}/${idx}.${ext}`;
    const up = await fetch(`${SB}/storage/v1/object/${BUCKET}/${p}`, {
      method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "x-upsert": "true", "Content-Type": ct }, body: buf,
    });
    if (!up.ok) return null;
    return `${SB}/storage/v1/object/public/${BUCKET}/${p}`;
  } catch { return null; }
}

const str = (v, max = 600) => typeof v === "string" && v.trim() ? v.slice(0, max) : null;
const num = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
const rec = (v) => Boolean(v) && typeof v === "object";

async function refreshProfile(handle, cur) {
  const d = await scFetch(`/v1/instagram/profile?handle=${encodeURIComponent(handle)}`);
  const u = rec(d?.data?.user) ? d.data.user : rec(d?.data) ? d.data : null;
  if (!u) return null;
  const rawFoto = str(u.profile_pic_url_hd ?? u.profile_pic_url, 1200);
  const foto = rawFoto ? (await mirror(rawFoto, handle, -1)) ?? null : null;
  return {
    seguidores: num(rec(u.edge_followed_by) ? u.edge_followed_by.count : null),
    seguindo: num(rec(u.edge_follow) ? u.edge_follow.count : null),
    posts: num(rec(u.edge_owner_to_timeline_media) ? u.edge_owner_to_timeline_media.count : null),
    curtidas: cur?.curtidas ?? null, foto, bio: str(u.biography),
    verificado: u.is_verified === true, categoria: str(u.category_name, 120),
  };
}

async function refreshMedia(handle) {
  const d = await scFetch(`/v1/instagram/user/posts?handle=${encodeURIComponent(handle)}`);
  const raw = Array.isArray(d?.posts) ? d.posts : [];
  const nodes = raw.map((p) => (rec(p) && rec(p.node) ? p.node : p)).filter(rec);
  if (!nodes.length) return null;
  const media = { images: [], captions: [], posts: [] };
  const push = (v) => {
    const u = str(v, 1200);
    if (u?.startsWith("http") && media.images.length < 10 && !media.images.includes(u)) media.images.push(u);
  };
  for (const n of nodes) {
    const likes = rec(n.edge_media_preview_like) ? num(n.edge_media_preview_like.count) : null;
    const comments = num(n.comment_count) ?? (rec(n.edge_media_preview_comment) ? num(n.edge_media_preview_comment.count) : null);
    const ts = num(n.taken_at_timestamp);
    media.posts.push({
      likes, comments, isVideo: n.is_video === true,
      takenAt: ts ? new Date(ts * 1000).toISOString().slice(0, 10) : (str(n.created_at, 30) ?? null),
      shortcode: str(n.shortcode, 40),
    });
    const caps = rec(n.edge_media_to_caption) && Array.isArray(n.edge_media_to_caption.edges) ? n.edge_media_to_caption.edges : [];
    const cap = caps.length && rec(caps[0]) && rec(caps[0].node) ? str(caps[0].node.text) : null;
    if (cap) media.captions.push(cap);
    const kids = rec(n.edge_sidecar_to_children) && Array.isArray(n.edge_sidecar_to_children.edges) ? n.edge_sidecar_to_children.edges : [];
    if (kids.length) for (const k of kids) push(rec(k) && rec(k.node) ? k.node.display_url : null);
    else push(n.display_url ?? n.thumbnail_src);
  }
  media.captions = media.captions.slice(0, 10);
  media.images = (await Promise.all(media.images.map((u, i) => mirror(u, handle, i)))).filter(Boolean);
  return media.images.length ? media : null;
}

// Lista todas as linhas (paginado) e filtra as com URL morta.
const rows = [];
for (let off = 0; ; off += 1000) {
  const page = await sb(`ig_cache?select=handle,perfil,media,media_at,perfil_at&offset=${off}&limit=1000`);
  rows.push(...page);
  if (page.length < 1000) break;
}
const targets = rows.filter((r) =>
  deadCdn(r.perfil?.foto) || (r.media?.images ?? []).some(deadCdn));
const queue = (ONLY ? targets.filter((t) => ONLY.includes(t.handle)) : targets).slice(0, LIMIT);
console.log(`${rows.length} handles — ${targets.length} com URLs mortas — processando ${queue.length}`);

let ok = 0, partial = 0, fail = 0;
for (const t of queue) {
  try {
    const upd = { updated_at: new Date().toISOString() };
    const needFoto = deadCdn(t.perfil?.foto);
    const needMedia = (t.media?.images ?? []).some(deadCdn);
    if (needMedia) {
      const m = await refreshMedia(t.handle);
      if (m) { upd.media = m; upd.media_at = new Date().toISOString(); }
    }
    if (needFoto) {
      const p = await refreshProfile(t.handle, t.perfil);
      if (p) { upd.perfil = p; upd.perfil_at = new Date().toISOString(); }
    }
    if (upd.perfil || upd.media) {
      await sb(`ig_cache?handle=eq.${t.handle}`, { method: "PATCH", body: JSON.stringify(upd) });
      ok++; console.log(`OK  ${t.handle} (foto:${Boolean(upd.perfil)} media:${upd.media?.images?.length ?? 0})`);
    } else { partial++; console.log(`--  ${t.handle} (scrape sem dados novos)`); }
  } catch (e) { fail++; console.log(`ERR ${t.handle}: ${e.message.slice(0, 90)}`); }
}
console.log(`\nfim: ${ok} recuperados · ${partial} sem dados novos · ${fail} erros`);
