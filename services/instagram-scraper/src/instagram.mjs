// Lê perfis abertos do Instagram pelos dados que a própria página traz no HTML.
// O Instagram não documenta esse formato: os nomes abaixo podem mudar sem aviso.

const HOME = "https://www.instagram.com";
const MAX_IMAGES = 10;
const MAX_VIDEOS = 3;
// Páginas de post abertas por perfil, só pra trocar a miniatura de 640px pela
// foto grande e pegar o resto do carrossel. Mais que isso é insistir à toa.
const MAX_PHOTO_PAGES = 4;

/** O Instagram recusou ou mudou o formato: quem chama deve usar a reserva. */
export class UpstreamError extends Error {}

const text = (value) => (typeof value === "string" && value.trim() ? value : null);
const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

export const isHandle = (value) => typeof value === "string" && /^[a-z0-9._]{1,30}$/i.test(value);

export function isMediaUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && /\.(cdninstagram\.com|fbcdn\.net)$/.test(url.hostname);
  } catch {
    return false;
  }
}

const mediaUrl = (value) => (isMediaUrl(value) ? value : null);

function* walk(value) {
  if (!value || typeof value !== "object") return;
  yield value;
  for (const child of Object.values(value)) yield* walk(child);
}

function embeddedJson(html) {
  const blocks = [];
  for (const [, body] of html.matchAll(/<script type="application\/json"[^>]*>(.*?)<\/script>/gs)) {
    try {
      blocks.push(JSON.parse(body));
    } catch { /* bloco que não é JSON puro não interessa */ }
  }
  return blocks;
}

function ensureOpen({ status, url }) {
  if (/\/(accounts\/login|challenge)/.test(new URL(url).pathname)) throw new UpstreamError("Instagram pediu login");
  if (status !== 200 && status !== 404) throw new UpstreamError(`Instagram recusou (HTTP ${status})`);
}

/** "1,219 posts" na descrição da página (o número não vem no resto dos dados). */
function postCount(html) {
  const [, digits, unit] = html.match(/<meta[^>]+content="[^"]*?([\d.,]+)([KM]?) posts\b/i) ?? [];
  if (!digits) return null;
  if (!unit) return Number(digits.replace(/[.,]/g, ""));
  return Math.round(Number(digits.replace(",", ".")) * (unit.toUpperCase() === "M" ? 1e6 : 1e3));
}

/** Perfil + posts da primeira tela; null quando o perfil não está disponível. */
export function parseProfile(page, handle) {
  ensureOpen(page);
  let user = null;
  let edges = null;
  for (const node of walk(embeddedJson(page.html))) {
    const found = node.xig_user_by_username;
    if (!found || typeof found !== "object") continue;
    if (text(found.username)) user = found;
    if (Array.isArray(found.polaris_ordered_timeline_connection?.edges)) {
      edges = found.polaris_ordered_timeline_connection.edges;
    }
  }
  if (!user) {
    if (page.status === 404 || page.html.includes('"pageID":"httpErrorPage"')) return null;
    throw new UpstreamError("página do perfil veio sem dados");
  }
  if (user.username.toLowerCase() !== handle.toLowerCase()) throw new UpstreamError("o Instagram devolveu outro perfil");
  const isPrivate = user.is_private === true;
  if (!isPrivate && !edges) throw new UpstreamError("formato do Instagram mudou");
  return {
    username: user.username,
    fullName: text(user.full_name),
    biography: text(user.biography),
    followers: number(user.follower_count),
    following: number(user.following_count),
    posts: postCount(page.html),
    isPrivate,
    isVerified: user.is_verified === true,
    profilePic: mediaUrl(user.profile_pic_url),
    links: (Array.isArray(user.bio_links) ? user.bio_links : []).map((link) => text(link?.url)).filter(Boolean),
    media: (edges ?? []).map((edge) => edge?.node).filter((node) => text(node?.code)).map((node) => ({
      code: node.code,
      type: { 2: "video", 8: "carousel" }[node.media_type] ?? "image",
      owner: text(node.user?.username),
      caption: text(node.caption?.text),
      thumbnail: mediaUrl(node.display_uri),
    })),
  };
}

const largest = (media) => {
  const candidates = (media?.image_versions2?.candidates ?? []).filter((c) => mediaUrl(c?.url));
  return candidates.sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? mediaUrl(media?.display_uri);
};

/** Página de um post → fotos grandes, capa e, se for reel, o mp4. null se o post não abriu. */
export function parsePost(page, code) {
  ensureOpen(page);
  for (const node of walk(embeddedJson(page.html))) {
    if (node.code !== code || !(node.image_versions2 || node.video_versions || node.carousel_media)) continue;
    const slides = Array.isArray(node.carousel_media) && node.carousel_media.length ? node.carousel_media : [node];
    return {
      images: slides.filter((slide) => !slide.video_versions?.length).map(largest).filter(Boolean),
      cover: largest(slides[0]),
      video: slides.flatMap((slide) => slide.video_versions ?? []).map((v) => mediaUrl(v?.url)).find(Boolean) ?? null,
    };
  }
  return null;
}

export async function fetchProfile(handle, load) {
  return parseProfile(await load(`${HOME}/${handle}/`), handle);
}

/** Fotos, vídeos e legendas prontos pro site; null quando o perfil não está disponível. */
export async function fetchMedia(handle, load) {
  const profile = await fetchProfile(handle, load);
  if (!profile) return null;

  // Post em parceria aparece no perfil, mas a foto é de outra conta: vai pro fim.
  const own = (post) => post.owner?.toLowerCase() === handle.toLowerCase();
  const posts = profile.media.toSorted((a, b) => Number(own(b)) - Number(own(a)));
  const photos = posts.filter((post) => post.type !== "video");
  const clips = posts.filter((post) => post.type === "video");
  const reels = clips.slice(0, MAX_VIDEOS);

  // Post que não abre só perde a versão grande. Bloqueio no meio também não
  // joga fora o que já veio do perfil.
  const details = new Map(await Promise.all([...photos.slice(0, MAX_PHOTO_PAGES), ...reels].map(async (post) => {
    const kind = post.type === "video" ? "reel" : "p";
    const detail = await load(`${HOME}/${post.owner ?? handle}/${kind}/${post.code}/`)
      .then((page) => parsePost(page, post.code))
      .catch((err) => {
        console.warn(`[instagram] post ${post.code}:`, err.message);
        return null;
      });
    return [post.code, detail];
  })));

  const firsts = [];
  const rest = [];
  for (const post of photos) {
    const [first, ...others] = details.get(post.code)?.images ?? [];
    firsts.push(first ?? post.thumbnail);
    // Até 2 a mais por carrossel: senão um post só toma a galeria inteira.
    rest.push(...others.slice(0, 2));
  }
  // Capa de reel entra por último: só importa em perfil com poucas fotos.
  const covers = clips.map((post) => details.get(post.code)?.cover ?? post.thumbnail);
  return {
    isPrivate: profile.isPrivate,
    images: [...new Set([...firsts, ...rest, ...covers].filter(Boolean))].slice(0, MAX_IMAGES),
    videos: reels.flatMap((post) => {
      const url = details.get(post.code)?.video;
      return url ? [{ url, caption: post.caption }] : [];
    }),
    captions: posts.map((post) => post.caption).filter(Boolean),
  };
}
