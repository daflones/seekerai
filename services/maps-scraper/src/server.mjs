// API interna do Google Maps. POST /maps busca lugares (contrato do Serper) e
// POST /place traz a ficha de um lugar: avaliações, fotos e horários.
// Sem domínio público: só os serviços do mesmo projeto no EasyPanel alcançam.

import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { placeDetails, searchMaps, UpstreamError } from "./google.mjs";

const MAX_BODY = 10_000;
const MAX_CONCURRENT = 6;
const MAX_QUEUE = 60;
const CACHE_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX = 500;
// Depois de falhas seguidas, para de insistir por um tempo: insistir com o
// Google bloqueando só prolonga o bloqueio e atrasa a reserva.
const FAILURES_TO_PAUSE = 3;
const PAUSE_MS = 5 * 60 * 1000;

const sha = (value) => createHash("sha256").update(value).digest();

export function createApp({ token, search = searchMaps, details = placeDetails, now = Date.now }) {
  if (!token) throw new Error("MAPS_SCRAPER_TOKEN ausente");
  const expected = sha(`Bearer ${token}`);
  const cache = new Map();
  const waiting = [];
  const stats = { ok: 0, cache: 0, falhas: 0, recusadas: 0, ultimaFalha: null };
  let active = 0;
  let failures = 0;
  let pausedUntil = 0;

  async function withSlot(run) {
    if (active >= MAX_CONCURRENT) await new Promise((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await run();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  }

  async function answer(run, input) {
    const key = JSON.stringify(input);
    const hit = cache.get(key);
    if (hit && now() - hit.at < CACHE_MS) {
      stats.cache++;
      return [200, hit.result];
    }
    if (now() < pausedUntil || waiting.length >= MAX_QUEUE) {
      stats.recusadas++;
      return [503, { erro: "indisponível no momento" }];
    }
    try {
      const result = await withSlot(() => run(input));
      failures = 0;
      stats.ok++;
      if (!result) return [404, { erro: "lugar não encontrado" }];
      if (!result.places || result.places.length) {
        cache.delete(key);
        cache.set(key, { at: now(), result });
        if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
      }
      return [200, result];
    } catch (err) {
      if (!(err instanceof UpstreamError)) throw err;
      stats.falhas++;
      stats.ultimaFalha = { em: new Date(now()).toISOString(), motivo: err.message };
      if (++failures >= FAILURES_TO_PAUSE) {
        pausedUntil = now() + PAUSE_MS;
        failures = 0;
      }
      console.error("[maps]", err.message);
      return [502, { erro: err.message }];
    }
  }

  async function route(req) {
    if (req.method === "GET" && req.url === "/health") {
      return [200, { ok: true, pausado: now() < pausedUntil, ...stats }];
    }
    if (!timingSafeEqual(sha(req.headers.authorization ?? ""), expected)) return [401, { erro: "não autorizado" }];
    const endpoint = req.method === "POST" ? { "/maps": [parseSearch, search], "/place": [parsePlace, details] }[req.url] : null;
    if (!endpoint) return [404, { erro: "não encontrado" }];

    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > MAX_BODY) return [413, { erro: "corpo grande demais" }];
    }
    const [parse, run] = endpoint;
    const input = parse(parseJson(body));
    return input ? answer(run, input) : [400, { erro: "entrada inválida" }];
  }

  return createServer((req, res) => {
    route(req)
      .catch((err) => {
        console.error("[maps] erro interno:", err);
        return [500, { erro: "erro interno" }];
      })
      .then(([status, payload]) => {
        res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(payload));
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

const localeOf = (raw) => ({
  gl: /^[a-z]{2}$/i.test(raw.gl ?? "") ? raw.gl.toLowerCase() : "br",
  hl: /^[a-z]{2}(-[a-z]{2})?$/i.test(raw.hl ?? "") ? raw.hl : "pt-BR",
});

function parsePlace(raw) {
  return /^\d{1,20}$/.test(raw?.cid ?? "") ? { cid: raw.cid, ...localeOf(raw) } : null;
}

function parseSearch(raw) {
  const q = typeof raw?.q === "string" ? raw.q.trim() : "";
  const page = raw?.page ?? 1;
  if (!q || q.length > 300 || !Number.isInteger(page) || page < 1 || page > 10) return null;
  return {
    q,
    ...localeOf(raw),
    page,
    ll: typeof raw.ll === "string" ? raw.ll : undefined,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8080);
  const server = createApp({ token: process.env.MAPS_SCRAPER_TOKEN });
  server.listen(port, () => console.log(`[maps] ouvindo na porta ${port}`));
  process.on("SIGTERM", () => server.close(() => process.exit(0)));
}
