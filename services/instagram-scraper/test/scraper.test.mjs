import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { fetchMedia, isMediaUrl, parsePost, parseProfile, UpstreamError } from "../src/instagram.mjs";
import { createApp } from "../src/server.mjs";

const cdn = (name) => `https://scontent-fra3-1.cdninstagram.com/v/${name}.jpg?oe=6B31A38C`;
const html = (data, { title = "Loja", description = "" } = {}) => `<html><head><title>${title}</title>
  <meta name="description" content="${description}" /></head>
  <script type="application/json" data-sjs>${JSON.stringify({ a: [{ data }] })}</script>
  <script type="application/json">não é json</script></html>`;
const page = (body, over = {}) => ({ status: 200, url: "https://www.instagram.com/loja/", html: body, ...over });

const post = (code, media_type, owner = "loja") => ({
  node: { code, media_type, display_uri: cdn(`mini-${code}`), caption: { text: `legenda ${code}` }, user: { username: owner } },
});
const user = {
  username: "Loja", full_name: "Loja Boa", biography: "Tudo certo", follower_count: 5776, following_count: 10,
  is_private: false, is_verified: false, profile_pic_url: cdn("avatar"), bio_links: [{ url: "http://wa.me/5511999999999" }],
};
const profileHtml = (edges, over = {}) => html([
  { xig_user_by_username: { ...user, ...over } },
  { xig_user_by_username: { pk: "1", polaris_ordered_timeline_connection: { edges } } },
], { description: "5,776 seguidores, 10 seguindo, 1,219 posts — Loja" });

const mediaPage = (media) => page(html({ xig_polaris_media: { if_not_gated_logged_out: media } }));
const big = (name) => ({ image_versions2: { candidates: [{ url: cdn(`${name}-p`), width: 320 }, { url: cdn(`${name}-g`), width: 1440 }] } });

test("lê os dados do perfil e os posts", () => {
  const profile = parseProfile(page(profileHtml([post("A", 1), post("B", 2), post("C", 8)])), "loja");
  assert.deepEqual({ ...profile, media: profile.media.map((m) => [m.code, m.type]) }, {
    username: "Loja", fullName: "Loja Boa", biography: "Tudo certo", followers: 5776, following: 10, posts: 1219,
    isPrivate: false, isVerified: false, profilePic: cdn("avatar"), links: ["http://wa.me/5511999999999"],
    media: [["A", "image"], ["B", "video"], ["C", "carousel"]],
  });
});

test("perfil indisponível é null; login, bloqueio e página vazia são erro", () => {
  assert.equal(parseProfile(page(`<script type="application/json">{"pageID":"httpErrorPage"}</script>`), "loja"), null);
  assert.throws(() => parseProfile(page("", { url: "https://www.instagram.com/accounts/login/?next=x" }), "loja"), UpstreamError);
  assert.throws(() => parseProfile(page("", { status: 429 }), "loja"), UpstreamError);
  assert.throws(() => parseProfile(page("<title>Instagram</title>"), "loja"), UpstreamError);
  assert.throws(() => parseProfile(page(html([{ xig_user_by_username: user }])), "loja"), UpstreamError);
  assert.throws(() => parseProfile(page(profileHtml([])), "outra"), UpstreamError);
});

test("conta privada vem sem posts", () => {
  const profile = parseProfile(page(html([{ xig_user_by_username: { ...user, is_private: true } }])), "loja");
  assert.equal(profile.isPrivate, true);
  assert.deepEqual(profile.media, []);
});

test("post: escolhe a foto maior, separa vídeo e ignora outros códigos", () => {
  const video = { video_versions: [{ url: "https://scontent-fra3-1.cdninstagram.com/o1/v.mp4" }] };
  assert.deepEqual(parsePost(mediaPage({ code: "A", ...big("a") }), "A"), { images: [cdn("a-g")], cover: cdn("a-g"), video: null });
  assert.deepEqual(parsePost(mediaPage({ code: "C", carousel_media: [big("c1"), { ...big("c2"), ...video }] }), "C"),
    { images: [cdn("c1-g")], cover: cdn("c1-g"), video: video.video_versions[0].url });
  assert.equal(parsePost(mediaPage({ code: "X", ...big("x") }), "A"), null);
});

test("mídias: post da loja antes do de parceiro, e post que falha usa a miniatura", async () => {
  const opened = [];
  const load = async (url) => {
    opened.push(url);
    if (url.endsWith("/loja/")) return page(profileHtml([post("P", 1, "parceiro"), post("A", 1), post("C", 8), post("R", 2)]));
    if (url.includes("/A/")) throw new UpstreamError("fora");
    if (url.includes("/C/")) return mediaPage({ code: "C", carousel_media: [big("c1"), big("c2"), big("c3"), big("c4")] });
    if (url.includes("/R/")) return mediaPage({ code: "R", ...big("r"), video_versions: [{ url: cdn("reel") }] });
    return mediaPage({ code: "P", ...big("p") });
  };
  const media = await fetchMedia("loja", load);
  assert.deepEqual(media.images, [cdn("mini-A"), cdn("c1-g"), cdn("p-g"), cdn("c2-g"), cdn("c3-g"), cdn("r-g")]);
  assert.deepEqual(media.videos, [{ url: cdn("reel"), caption: "legenda R" }]);
  assert.equal(media.captions.at(-1), "legenda P");
  assert.ok(opened.includes("https://www.instagram.com/parceiro/p/P/"));
});

test("nunca abre mais de 8 páginas por perfil", async () => {
  let opened = 0;
  const edges = Array.from({ length: 12 }, (_, i) => post(`X${i}`, i % 2 ? 1 : 2));
  await fetchMedia("loja", async (url) => { opened++; return url.endsWith("/loja/") ? page(profileHtml(edges)) : page(""); });
  assert.equal(opened, 8);
});

test("só aceita endereço de mídia do Instagram", () => {
  assert.equal(isMediaUrl(cdn("a")), true);
  for (const url of ["http://a.cdninstagram.com/x", "https://cdninstagram.com.mal.com/x", "https://malcdninstagram.com/x",
    "https://a.cdninstagram.com:8443/x", "https://169.254.169.254/", "file:///etc/passwd", null]) {
    assert.equal(isMediaUrl(url), false, String(url));
  }
});

async function withApp(options, run) {
  const server = createApp({ token: "segredo", ...options }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const call = (path, body, token = "segredo") => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  try {
    await run(call);
  } finally {
    server.close();
  }
}

test("exige token e valida a entrada", () => withApp({ load: async () => page(profileHtml([])) }, async (call) => {
  assert.equal((await call("/profile", { handle: "loja" }, "errado")).status, 401);
  for (const handle of ["", "a/b", "../x", "a".repeat(31), 3]) assert.equal((await call("/profile", { handle })).status, 400);
  assert.equal((await call("/video", { url: "https://exemplo.com/a.mp4" })).status, 400);
  assert.equal((await call("/toString", {})).status, 404);
  assert.equal((await call("/profile", { handle: "loja" })).status, 200);
}));

test("pedidos iguais viram uma leitura e depois saem do cache", async () => {
  let reads = 0;
  const load = async () => { reads++; await new Promise((r) => setTimeout(r, 30)); return page(profileHtml([])); };
  await withApp({ load }, async (call) => {
    const answers = await Promise.all([1, 2, 3].map(() => call("/profile", { handle: "loja" })));
    assert.deepEqual(answers.map((r) => r.status), [200, 200, 200]);
    assert.equal((await call("/profile", { handle: "LOJA" })).status, 200);
    assert.equal(reads, 1);
  });
});

test("bloqueios seguidos pausam a leitura e depois ela volta", async () => {
  let clock = 0;
  let blocked = true;
  const load = async () => page(profileHtml([]), blocked ? { status: 429 } : {});
  await withApp({ load, now: () => clock }, async (call) => {
    const status = async () => (await call("/profile", { handle: "loja" })).status;
    assert.deepEqual([await status(), await status(), await status(), await status()], [502, 502, 502, 503]);
    assert.equal((await (await call("/health")).json()).pausado, true);
    blocked = false;
    clock += 11 * 60 * 1000;
    assert.equal(await status(), 200);
  });
});

test("nunca abre mais de 3 páginas nem converte mais de 1 vídeo ao mesmo tempo", async () => {
  const peak = { page: 0, video: 0 };
  const now = { page: 0, video: 0 };
  const busy = async (kind, value) => {
    peak[kind] = Math.max(peak[kind], ++now[kind]);
    await new Promise((r) => setTimeout(r, 10));
    now[kind]--;
    return value;
  };
  await withApp({
    load: (url) => busy("page", page(profileHtml([], { username: new URL(url).pathname.slice(1, -1) }))),
    video: () => busy("video", Buffer.from("mp4")),
  }, async (call) => {
    await Promise.all(Array.from({ length: 9 }, (_, i) => call("/profile", { handle: `loja${i}` })));
    const videos = await Promise.all([1, 2, 3].map(() => call("/video", { url: cdn("reel") })));
    assert.equal(videos[0].headers.get("content-type"), "video/mp4");
    assert.deepEqual(peak, { page: 3, video: 1 });
  });
});
