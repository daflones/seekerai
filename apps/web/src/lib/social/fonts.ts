import "server-only";

// Tipografia do Social Studio no render satori: famílias do Google Fonts
// baixadas no servidor (TTF) e cacheadas em memória — o browser nunca
// toca fonts.googleapis.com. Só as famílias da allowlist podem ser
// carregadas (o Art Director escolhe entre elas).

import { ART_FONTS } from "./fonts-list";
import { fontSpec } from "./typography-catalog";

export { ART_FONTS };
export type { ArtFont } from "./fonts-list";
import type { ArtFont } from "./fonts-list";

const FONT_SET = new Set<string>(ART_FONTS);

export function fontOrDefault(v: unknown, fb: ArtFont = "Montserrat"): ArtFont {
  return typeof v === "string" && FONT_SET.has(v) ? (v as ArtFont) : fb;
}

interface LoadedFont { name: string; data: ArrayBuffer; weight: 400 | 500 | 600 | 700 | 800 | 900; style: "normal" | "italic" }

const cache = new Map<string, Promise<LoadedFont[]>>();

/** Pede o CSS da família com UA antigo → Google devolve URLs .ttf.
 *  Pesos por família conforme o catálogo curado (auditado no css2) —
 *  pedir um peso inexistente derruba a URL inteira com HTTP 400.
 *  Itálico incluído (`ital,wght`) quando a família o oferece — famílias
 *  sem variante itálica simplesmente devolvem só os blocos normal. */
async function fetchFamily(name: string): Promise<LoadedFont[]> {
  const weights = fontSpec(name)?.pesos_editor.length
    ? fontSpec(name)!.pesos_editor
    : [400, 700];
  const axes = weights.flatMap((w) => [`0,${w}`, `1,${w}`]).join(";");
  const q = `family=${encodeURIComponent(name)}:ital,wght@${axes}`;
  const css = await fetch(`https://fonts.googleapis.com/css2?${q}&display=swap`, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 6.1) AppleWebKit/537.36" },
    signal: AbortSignal.timeout(15_000),
  }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  const out: LoadedFont[] = [];
  const blocks = css.match(/@font-face\s*{[^}]+}/g) ?? [];
  for (const b of blocks) {
    const url = b.match(/url\((https:[^)]+)\)/)?.[1];
    const weight = Number(b.match(/font-weight:\s*(\d+)/)?.[1] ?? 400);
    const italic = /font-style:\s*italic/.test(b);
    if (!url || !weights.includes(weight)) continue;
    const data = await fetch(url, { signal: AbortSignal.timeout(20_000) })
      .then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    if (data && data.byteLength > 1000) {
      out.push({ name, data, weight: weight as LoadedFont["weight"], style: italic ? "italic" : "normal" });
    }
  }
  return out;
}

/** Carrega as famílias pedidas (+ Inter como base) pro ImageResponse. */
export async function loadArtFonts(families: string[]): Promise<{ name: string; data: ArrayBuffer; weight: 400 | 500 | 600 | 700 | 800 | 900; style: "normal" | "italic" }[]> {
  const wanted = [...new Set(["Inter", ...families.filter((f) => FONT_SET.has(f))])];
  const lists = await Promise.all(wanted.map((f) => {
    let p = cache.get(f);
    if (!p) { p = fetchFamily(f); cache.set(f, p); }
    return p.catch(() => [] as LoadedFont[]);
  }));
  return lists.flat();
}
