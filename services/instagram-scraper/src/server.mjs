// API interna do Instagram: perfil, mídias e cópia leve de vídeo.
// Sem domínio público: só os serviços do mesmo projeto no EasyPanel alcançam.

import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { closeBrowser, loadPage } from "./browser.mjs";
import { fetchMedia, fetchProfile, isHandle, isMediaUrl, UpstreamError } from "./instagram.mjs";
import { lightVideo } from "./video.mjs";

const MAX_BODY = 10_000;
const MAX_PAGES = 3;
const MAX_QUEUE = 60;
const CACHE_MS = 30 * 60 * 1000;
const CACHE_MAX = 200;
// Depois de falhas seguidas, para de insistir por um tempo: insistir com o
// Instagram bloqueando só prolonga o bloqueio e atrasa a reserva.
const FAILURES_TO_PAUSE = 3;
const PAUSE_MS = 10 * 60 * 1000;

const sha = (value) => createHash("sha256").update(value).digest();

/** Fila simples: no máximo `max` tarefas ao mesmo tempo, as outras esperam. */
function limiter(max) {
  const waiting = [];
  let active = 0;
  return {
    waiting,
    async run(task) {
      if (active >= max) await new Promise((resolve) => waiting.push(resolve));
      else active++;
      try {
        return await task();
      } finally {
        const next = waiting.shift();
        if (next) next();
        else active--;
      }
    },
  };
}

export function createApp({ token, load = loadPage, video = lightVideo, now = Date.now }) {
  if (!token) throw new Error("INSTAGRAM_SCRAPER_TOKEN ausente");
  const expected = sha(`Bearer ${token}`);
  const cache = new Map();
  const running = new Map();
  const pages = limiter(MAX_PAGES);
  const videos = limiter(1);
  const stats = { ok: 0, cache: 0, videos: 0, falhas: 0, recusadas: 0, ultimaFalha: null };
  let failures = 0;
  let pausedUntil = 0;

  const limitedLoad = (url) => pages.run(() => load(url));

  function fail(err) {
    if (!(err instanceof UpstreamError)) throw err;
    stats.falhas++;
    stats.ultimaFalha = { em: new Date(now()).toISOString(), motivo: err.message };
    console.error("[instagram]", err.message);
    return [502, { erro: err.message }];
  }

  async function read(key, fetcher, handle) {
    try {
      const result = await fetcher(handle, limitedLoad);
      failures = 0;
      stats.ok++;
      if (!result) return [404, { erro: "perfil não disponível" }];
      cache.delete(key);
      cache.set(key, { at: now(), result });
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      return [200, result];
    } catch (err) {
      const answer = fail(err);
      if (++failures >= FAILURES_TO_PAUSE) {
        pausedUntil = now() + PAUSE_MS;
        failures = 0;
      }
      return answer;
    }
  }

  const reader = (name, fetcher) => (raw) => {
    if (!isHandle(raw?.handle)) return null;
    const handle = raw.handle.toLowerCase();
    const key = `${name}:${handle}`;
    const hit = cache.get(key);
    if (hit && now() - hit.at < CACHE_MS) {
      stats.cache++;
      return [200, hit.result];
    }
    // Dois pedidos do mesmo perfil ao mesmo tempo viram uma leitura só.
    if (running.has(key)) return running.get(key);
    if (now() < pausedUntil || pages.waiting.length >= MAX_QUEUE) {
      stats.recusadas++;
      return [503, { erro: "indisponível no momento" }];
    }
    const task = read(key, fetcher, handle).finally(() => running.delete(key));
    running.set(key, task);
    return task;
  };

  // Falha de vídeo não pausa a leitura: é outro servidor, e link vencido é comum.
  const convert = (raw) => {
    if (!isMediaUrl(raw?.url)) return null;
    if (videos.waiting.length >= MAX_QUEUE) {
      stats.recusadas++;
      return [503, { erro: "indisponível no momento" }];
    }
    return videos.run(() => video({ url: raw.url })).then((bytes) => {
      stats.videos++;
      return [200, bytes];
    }).catch(fail);
  };

  const endpoints = {
    "/profile": reader("profile", fetchProfile),
    "/media": reader("media", fetchMedia),
    "/video": convert,
  };

  async function route(req) {
    if (req.method === "GET" && req.url === "/health") {
      return [200, { ok: true, pausado: now() < pausedUntil, ...stats }];
    }
    if (!timingSafeEqual(sha(req.headers.authorization ?? ""), expected)) return [401, { erro: "não autorizado" }];
    const endpoint = req.method === "POST" && Object.hasOwn(endpoints, req.url) ? endpoints[req.url] : null;
    if (!endpoint) return [404, { erro: "não encontrado" }];

    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > MAX_BODY) return [413, { erro: "corpo grande demais" }];
    }
    return (await endpoint(parseJson(body))) ?? [400, { erro: "entrada inválida" }];
  }

  return createServer((req, res) => {
    route(req)
      .catch((err) => {
        console.error("[instagram] erro interno:", err);
        return [500, { erro: "erro interno" }];
      })
      .then(([status, payload]) => {
        if (Buffer.isBuffer(payload)) res.writeHead(status, { "Content-Type": "video/mp4" }).end(payload);
        else res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(payload));
      });
  });
}

function parseJson(body) {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8080);
  const server = createApp({ token: process.env.INSTAGRAM_SCRAPER_TOKEN });
  server.listen(port, () => console.log(`[instagram] ouvindo na porta ${port}`));
  process.on("SIGTERM", () => server.close(() => closeBrowser().finally(() => process.exit(0))));
}
