import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { parsePlaces, placeDetails, searchMaps, UpstreamError } from "../src/google.mjs";
import { createApp } from "../src/server.mjs";

function business(over = {}) {
  const b = [];
  b[2] = ["Rua Duque de Caxias, 576 - Centro", "Campinas - SP", "13015-311"];
  b[4] = []; b[4][7] = 4.9; b[4][8] = 570;
  b[7] = ["/url?q=https://duque.com/%3Fa%3D1&opi=1"];
  b[9] = [null, null, -22.9, -47.05];
  b[10] = "0x94c8cf38e82380d7:0xeda0ad7896c6f519";
  b[11] = "Duque Barbearia";
  b[13] = ["Barbearia"];
  b[72] = [[["x", 10, 12, null, null, null, ["https://lh3.googleusercontent.com/a=w152-h86-k-no"]]]];
  b[78] = "ChIJabc";
  b[178] = [["(19) 98125-2644", [["(19) 98125-2644", 1], ["+55 19 98125-2644", 2]]]];
  b[203] = [[["terça-feira", 2, [], [["09:00–12:00"], ["14:00–20:00"]]], ["domingo", 7, [], [["Fechado"]]]]];
  return Object.assign(b, over);
}
const reply = (...list) => {
  const rows = list.map((b) => { const row = []; row[14] = b; return row; });
  return `)]}'\n${JSON.stringify([["q", [["cabeçalho"], ...rows]]])}`;
};

test("converte a resposta do Google pro formato do Serper", () => {
  assert.deepEqual(parsePlaces(reply(business())), [{
    title: "Duque Barbearia",
    address: "Rua Duque de Caxias, 576 - Centro, Campinas - SP, 13015-311",
    latitude: -22.9, longitude: -47.05, rating: 4.9, ratingCount: 570, type: "Barbearia",
    website: "https://duque.com/?a=1", phoneNumber: "+55 19 98125-2644",
    openingHours: { "terça-feira": "09:00–12:00, 14:00–20:00", domingo: "Fechado" },
    thumbnailUrl: "https://lh3.googleusercontent.com/a=w408-h306-k-no",
    cid: "17122876516699927833", fid: "0x94c8cf38e82380d7:0xeda0ad7896c6f519", placeId: "ChIJabc",
  }]);
});

test("lugar sem site, telefone, foto e horário não quebra", () => {
  const [p] = parsePlaces(reply(business({ 7: null, 72: null, 178: null, 203: null })));
  assert.deepEqual([p.website, p.phoneNumber, p.thumbnailUrl, p.openingHours], [undefined, undefined, undefined, undefined]);
});

test("sem resultados é lista vazia; formato desconhecido é erro", () => {
  assert.deepEqual(parsePlaces(`)]}'\n[["q",null]]`), []);
  assert.throws(() => parsePlaces("<html>captcha</html>"), UpstreamError);
  assert.throws(() => parsePlaces(reply(business({ 78: null, 2: null }))), UpstreamError);
});

test("sem centro, localiza a cidade e centra nela; com centro, vai direto", async () => {
  const urls = [];
  const fake = async (url) => { urls.push(new URL(url).searchParams.get("pb")); return { status: 200, url, text: async () => reply(business()) }; };
  const first = await searchMaps({ q: "barbearia em Campinas", gl: "br", hl: "pt-BR", page: 1 }, fake);
  assert.equal(first.ll, "@-22.9,-47.05,13z");
  assert.equal(urls.length, 2);
  await searchMaps({ q: "barbearia em Campinas", gl: "br", hl: "pt-BR", page: 3, ll: first.ll }, fake);
  assert.equal(urls.length, 3);
  assert.match(urls[2], /!2d-47\.05!3d-22\.9.*!8i40!/);
});

test("bloqueio do Google vira UpstreamError", async () => {
  const blocked = async (url) => ({ status: 429, url, text: async () => "" });
  await assert.rejects(searchMaps({ q: "x", gl: "br", hl: "pt-BR", page: 1 }, blocked), UpstreamError);
});

const CID = "17122876516699927833";
const detail = (b) => async (url) => ({ status: 200, url, text: async () => `)]}'\n${JSON.stringify([null, null, null, null, null, null, b])}` });

test("ficha traz avaliações com texto e fotos sem repetir nem Street View", async () => {
  const photo = (id, label = "Foto") => { const p = []; p[6] = [`https://lh3.googleusercontent.com/${id}=w203-h100-k-no`]; p[20] = label; return p; };
  const review = (texto) => [[null, [null, null, null, null, [null, null, null, null, null, ["Maria", "https://lh3.googleusercontent.com/m"]], null, "há 2 meses"], Object.assign([[5]], { 15: texto ? [[texto]] : null })]];
  const b = business();
  b[37] = [[photo("rua", "Street View"), photo("a")]];
  b[51] = [[photo("a"), photo("b")]];
  b[72] = null;
  b[175] = []; b[175][9] = [[[review("Ótimo atendimento"), review(null)]]];
  const place = await placeDetails({ cid: CID, gl: "br", hl: "pt-BR" }, detail(b));
  assert.deepEqual(place.photos, ["https://lh3.googleusercontent.com/a=w1600-h1200-k-no", "https://lh3.googleusercontent.com/b=w1600-h1200-k-no"]);
  assert.deepEqual(place.reviews, [{ rating: 5, snippet: "Ótimo atendimento", date: "há 2 meses", user: { name: "Maria", thumbnail: "https://lh3.googleusercontent.com/m" } }]);
  assert.equal(place.openingHours.domingo, "Fechado");
});

test("ficha: lugar inexistente é null e lugar trocado é erro", async () => {
  assert.equal(await placeDetails({ cid: CID, gl: "br", hl: "pt-BR" }, detail(null)), null);
  await assert.rejects(placeDetails({ cid: "123", gl: "br", hl: "pt-BR" }, detail(business())), UpstreamError);
});

async function withApp(options, run) {
  const app = createApp({ token: "segredo", ...options });
  app.listen(0);
  await once(app, "listening");
  const base = `http://127.0.0.1:${app.address().port}`;
  const post = (body, auth = "Bearer segredo", path = "/maps") =>
    fetch(`${base}${path}`, { method: "POST", headers: { authorization: auth }, body: JSON.stringify(body) });
  try { await run(post, base); } finally { app.close(); app.closeAllConnections(); }
}

test("exige token e valida a entrada", async () => {
  await withApp({ search: async () => ({ places: [] }) }, async (post) => {
    assert.equal((await post({ q: "x" }, "Bearer errado")).status, 401);
    assert.equal((await post({ q: "" })).status, 400);
    assert.equal((await post({ q: "x", page: 99 })).status, 400);
    assert.equal((await post({ q: "x" })).status, 200);
  });
});

test("/place valida o cid e responde 404 quando não acha", async () => {
  await withApp({ details: async ({ cid }) => (cid === "1" ? { title: "a" } : null) }, async (post) => {
    assert.equal((await post({ cid: "abc" }, undefined, "/place")).status, 400);
    assert.equal((await post({ cid: "2" }, undefined, "/place")).status, 404);
    assert.equal((await (await post({ cid: "1" }, undefined, "/place")).json()).title, "a");
  });
});

test("reaproveita busca repetida", async () => {
  let calls = 0;
  await withApp({ search: async () => { calls++; return { places: [{ title: "a" }] }; } }, async (post) => {
    await post({ q: "x" });
    assert.equal((await (await post({ q: "x" })).json()).places.length, 1);
    assert.equal(calls, 1);
  });
});

test("falhas seguidas pausam as consultas e depois voltam", async () => {
  let calls = 0;
  let clock = 1_000_000;
  const search = async () => { calls++; throw new UpstreamError("recusou"); };
  await withApp({ search, now: () => clock }, async (post) => {
    for (let i = 0; i < 3; i++) assert.equal((await post({ q: `x${i}` })).status, 502);
    assert.equal((await post({ q: "y" })).status, 503);
    assert.equal(calls, 3);
    clock += 5 * 60 * 1000 + 1;
    assert.equal((await post({ q: "y" })).status, 502);
  });
});

test("nunca passa de 6 consultas ao mesmo tempo", async () => {
  let running = 0;
  let peak = 0;
  const search = async () => {
    peak = Math.max(peak, ++running);
    await new Promise((r) => setTimeout(r, 10));
    running--;
    return { places: [] };
  };
  await withApp({ search }, async (post) => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => post({ q: `x${i}` })));
    assert.equal(peak, 6);
  });
});
