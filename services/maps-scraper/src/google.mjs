// Consulta a lista do Google Maps por HTTP (sem navegador) e devolve no mesmo
// formato do Serper /maps, pra quem consome poder trocar um pelo outro.
// O Google não documenta esse formato: os índices abaixo podem mudar sem aviso.

const PAGE_SIZE = 20;
const TIMEOUT_MS = 8_000;
const CITY_ZOOM = 13;

/** O Google recusou ou mudou o formato: quem chama deve usar a reserva. */
export class UpstreamError extends Error {}

const at = (value, ...path) => path.reduce((acc, key) => acc?.[key], value);
const text = (value) => (typeof value === "string" && value.trim() ? value : undefined);
const number = (value) => (typeof value === "number" ? value : undefined);

export function buildUrl({ q, gl, hl, lat, lng, zoom, offset }) {
  const pb = `!4m12!1m3!1d3826.902183192154!2d${lng}!3d${lat}!2m3!1f0!2f0!3f0!3m2!1i600!2i800!4f${zoom}.0` +
    `!7i${PAGE_SIZE}!8i${offset}!10b1!12m22!1m3!18b1!30b1!34e1!2m3!5m1!6e2!20e3!4b0!10b1!12b1!13b1!16b1` +
    "!17m1!3e1!20m3!5e2!6b1!14b1!46m1!1b0!96b1!19m4!2m3!1i360!2i120!4i8" +
    // Pede também a foto da fachada; sem este bloco ela não vem.
    "!20m13!2m2!1i203!2i100!3m2!2i4!5b1!6m6!1m2!1i86!2i86!1m2!1i408!2i240";
  return `https://maps.google.com/search?${new URLSearchParams({ tbm: "map", authuser: "0", hl, gl, q, pb })}`;
}

/** Links externos vêm embrulhados em "/url?q=<site>&...". */
export function unwrapUrl(value) {
  const raw = text(value);
  if (!raw) return undefined;
  if (!raw.startsWith("/url?")) return raw;
  return new URL(raw, "https://www.google.com").searchParams.get("q") ?? undefined;
}

/** "0x94c8...:0xeda0..." → cid decimal, usado em google.com/maps?cid=. */
function cidOf(fid) {
  const hex = text(fid)?.split(":")[1];
  return hex && /^0x[0-9a-f]+$/i.test(hex) ? BigInt(hex).toString() : undefined;
}

function openingHoursOf(b) {
  const days = at(b, 203, 0);
  if (!Array.isArray(days)) return undefined;
  const entries = days.flatMap((day) => {
    const slots = Array.isArray(day?.[3]) ? day[3].map((s) => text(s?.[0])).filter(Boolean) : [];
    return text(day?.[0]) && slots.length ? [[day[0], slots.join(", ")]] : [];
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function toPlace(b) {
  const phones = at(b, 178, 0, 1);
  const international = Array.isArray(phones) ? phones.find((p) => p?.[1] === 2)?.[0] : undefined;
  return {
    title: b[11],
    address: Array.isArray(b[2]) ? b[2].join(", ") : undefined,
    latitude: number(at(b, 9, 2)),
    longitude: number(at(b, 9, 3)),
    rating: number(at(b, 4, 7)),
    ratingCount: number(at(b, 4, 8)),
    type: text(at(b, 13, 0)),
    website: unwrapUrl(at(b, 7, 0)),
    phoneNumber: text(international) ?? text(at(b, 178, 0, 0)),
    openingHours: openingHoursOf(b),
    thumbnailUrl: text(at(b, 72, 0, 0, 6, 0))?.replace(/=w\d+-h\d+[^/]*$/, "=w408-h306-k-no"),
    cid: cidOf(b[10]),
    fid: text(b[10]),
    placeId: text(b[78]),
  };
}

export function parsePlaces(body) {
  let data;
  try {
    data = JSON.parse(body.slice(body.indexOf("\n") + 1));
  } catch {
    throw new UpstreamError("resposta do Google não é JSON");
  }
  const container = at(data, 0);
  if (!Array.isArray(container)) throw new UpstreamError("formato do Google mudou");
  const items = container[1];
  if (items == null) return [];
  if (!Array.isArray(items)) throw new UpstreamError("formato do Google mudou");
  // O primeiro item é o cabeçalho da busca; os lugares vêm depois.
  const rows = items.slice(1);
  const places = rows.map((row) => row?.[14]).filter((b) => text(b?.[11])).map(toPlace);
  if (rows.length && !places.some((p) => p.placeId && p.address)) {
    throw new UpstreamError("formato do Google mudou");
  }
  return places;
}

async function fetchPlaces(params, fetchImpl) {
  let res;
  let body;
  try {
    res = await fetchImpl(buildUrl(params), { signal: AbortSignal.timeout(TIMEOUT_MS) });
    body = await res.text();
  } catch (err) {
    throw new UpstreamError(`Google não respondeu: ${err instanceof Error ? err.message : err}`);
  }
  if (res.status !== 200 || res.url?.includes("/sorry/")) {
    throw new UpstreamError(`Google recusou (HTTP ${res.status})`);
  }
  return parsePlaces(body);
}

const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

export function parseLl(ll) {
  const m = /^@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+)(?:\.\d+)?z$/.exec(ll ?? "");
  if (!m) return null;
  const [lat, lng, zoom] = m.slice(1).map(Number);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && zoom >= 1 && zoom <= 21 ? { lat, lng, zoom } : null;
}

/** Mesmo contrato do Serper: { q, gl, hl, page, ll } → { ll, places }. */
export async function searchMaps({ q, gl, hl, page, ll }, fetchImpl = fetch) {
  let center = parseLl(ll);
  if (!center) {
    // Sem centro, o Google acha a cidade pelo texto mesmo com o mapa do mundo
    // aberto. Daí centra nela, senão as páginas seguintes saem ralas.
    const found = (await fetchPlaces({ q, gl, hl, lat: 0, lng: 0, zoom: 2, offset: 0 }, fetchImpl))
      .filter((p) => p.latitude !== undefined && p.longitude !== undefined);
    if (!found.length) return { places: [] };
    center = {
      lat: median(found.map((p) => p.latitude)),
      lng: median(found.map((p) => p.longitude)),
      zoom: CITY_ZOOM,
    };
  }
  const places = await fetchPlaces({ q, gl, hl, ...center, offset: (page - 1) * PAGE_SIZE }, fetchImpl);
  return { ll: `@${center.lat},${center.lng},${center.zoom}z`, places };
}
