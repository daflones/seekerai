"use client";

// Cursor de marca personalizável. Estilo/cor/tamanho vêm de
// localStorage["seeker-cursor"] e viram imagens SVG aplicadas pelo
// `cursor: url()` do CSS (desenhado pelo sistema, sem atraso). Limites
// duros: escala presa em [0.5, 2.5]. "native" usa o cursor do sistema.
import { useEffect } from "react";

const INTERACTIVE = "a,button,summary,[role=button],input,select,textarea,label,option,details,[data-cursor]";
const TEXTUAL = "input[type=text],input[type=email],input[type=password],input[type=search],input[type=tel],input[type=url],input[type=number],textarea,[contenteditable=true]";

export const CURSOR_STYLES = ["lupa", "arrow", "dot", "ring", "cross", "native"] as const;
export type CursorStyle = (typeof CURSOR_STYLES)[number];
export interface CursorPrefs { style: CursorStyle; color: string; scale: number; }
export const CURSOR_KEY = "seeker-cursor";
export const CURSOR_EVENT = "seeker:cursor";
// Padrão pra todo usuário novo: seta azul no tamanho máximo do slider.
export const DEFAULT_PREFS: CursorPrefs = { style: "arrow", color: "#7dd3fc", scale: 2.5 };
const SCALE_MIN = 0.5, SCALE_MAX = 2.5;

export function readCursorPrefs(): CursorPrefs {
  try {
    const raw = localStorage.getItem(CURSOR_KEY);
    if (!raw) return DEFAULT_PREFS;
    const d = JSON.parse(raw) as Partial<CursorPrefs>;
    return {
      style: (CURSOR_STYLES as readonly string[]).includes(d.style ?? "") ? d.style as CursorStyle : DEFAULT_PREFS.style,
      color: /^#[0-9a-fA-F]{6}$/.test(d.color ?? "") ? d.color! : DEFAULT_PREFS.color,
      scale: Math.min(SCALE_MAX, Math.max(SCALE_MIN, Number(d.scale) || 1)),
    };
  } catch { return DEFAULT_PREFS; }
}

export function writeCursorPrefs(p: CursorPrefs) {
  try { localStorage.setItem(CURSOR_KEY, JSON.stringify(p)); } catch { /* quota */ }
  window.dispatchEvent(new CustomEvent(CURSOR_EVENT, { detail: p }));
}

// ── Cursor nativo com imagem própria ─────────────────────────────────
// Antes o cursor era um <div> movido por JS a cada frame: em máquina
// fraca ele ficava atrás do mouse (lag de 1+ frames, recalcula estilo a
// cada movimento). Agora o desenho vira um SVG e vai no `cursor: url()`
// do CSS — quem desenha é o sistema operacional, na mesma velocidade do
// cursor padrão, com ZERO JavaScript rodando enquanto o mouse se mexe.
// Limite dos navegadores: imagem de cursor até 128px (cortamos antes).
type Mode = "default" | "link" | "text";
interface Img { url: string; hx: number; hy: number; }
const MAX_PX = 124;
const OUTLINE = "rgba(8,10,20,.6)";

function svgImg(w: number, h: number, hx: number, hy: number, body: string, c: string): Img {
  w = Math.min(MAX_PX, Math.ceil(w)); h = Math.min(MAX_PX, Math.ceil(h));
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>`
    + `<defs><filter id='g' filterUnits='userSpaceOnUse' x='0' y='0' width='${w}' height='${h}'><feDropShadow dx='0' dy='0' stdDeviation='1.6' flood-color='${c}' flood-opacity='.65'/></filter></defs>`
    + body + `</svg>`;
  return {
    url: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    hx: Math.max(0, Math.min(w - 1, Math.round(hx))),
    hy: Math.max(0, Math.min(h - 1, Math.round(hy))),
  };
}

// Círculo centrado numa imagem quadrada; `ring` desenha o anel (lupa tem cabo).
function circleImg(c: string, s: number, o: { dot?: number; dotAlpha?: number; ring?: number; handle?: boolean; dotted?: boolean; cross?: number }): Img {
  const pad = 5;
  const ringR = (o.ring ?? 0) / 2 * s, dotR = (o.dot ?? 0) / 2 * s, crossH = (o.cross ?? 0) / 2 * s;
  const handle = o.handle ? 9 * s : 0;
  let half = Math.max(ringR + handle, dotR, crossH) + pad;
  half = Math.min(half, MAX_PX / 2);
  const C = half, size = half * 2;
  let body = "";
  if (ringR) {
    const sw = Math.max(1.5, 2 * Math.min(s, 1.6));
    const dash = o.dotted ? ` stroke-dasharray='${sw} ${sw * 1.6}'` : "";
    body += `<circle cx='${C}' cy='${C}' r='${ringR - sw / 2}' fill='none' stroke='${OUTLINE}' stroke-width='${sw + 2}'${dash}/>`;
    body += `<circle cx='${C}' cy='${C}' r='${ringR - sw / 2}' fill='none' stroke='${c}' stroke-width='${sw}' filter='url(#g)'${dash}/>`;
    if (o.handle) {
      const a = ringR * 0.7071, x1 = C + a, y1 = C + a, x2 = x1 + 7 * s, y2 = y1 + 7 * s;
      body += `<line x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}' stroke='${OUTLINE}' stroke-width='${sw + 3}' stroke-linecap='round'/>`;
      body += `<line x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}' stroke='${c}' stroke-width='${sw + 1}' stroke-linecap='round' filter='url(#g)'/>`;
    }
  }
  if (crossH) {
    const sw = Math.max(1.5, 2 * Math.min(s, 1.4));
    const d = `M${C} ${C - crossH}V${C + crossH}M${C - crossH} ${C}H${C + crossH}`;
    body += `<path d='${d}' stroke='${OUTLINE}' stroke-width='${sw + 2}'/><path d='${d}' stroke='${c}' stroke-width='${sw}' filter='url(#g)'/>`;
  }
  if (dotR) body += `<circle cx='${C}' cy='${C}' r='${dotR}' fill='${c}' fill-opacity='${o.dotAlpha ?? 1}' stroke='${OUTLINE}' stroke-width='1' filter='url(#g)'/>`;
  return svgImg(size, size, C, C, body, c);
}

function arrowImg(c: string, s: number, link: boolean): Img {
  const k = (19 / 24) * s, pad = 3;               // mesma seta de antes (19px × escala)
  const P = (x: number, y: number) => `${pad + (x - 3) * k},${pad + (y - 2) * k}`;
  const d = `M${P(3, 2)}L${P(11.4, 20.5)}L${P(13.5, 12.7)}L${P(21.3, 10.6)}Z`;
  const w = pad * 2 + 18.3 * k + (link ? 6 * s : 0), h = pad * 2 + 18.5 * k + (link ? 6 * s : 0);
  let body = `<path d='${d}' fill='${c}' stroke='${OUTLINE}' stroke-width='1.4' stroke-linejoin='round' filter='url(#g)'/>`;
  if (link) {
    const cx = pad + 17 * k, cy = pad + 17 * k, r = 3.4 * s;
    body += `<circle cx='${cx}' cy='${cy}' r='${r}' fill='none' stroke='${OUTLINE}' stroke-width='${1.6 * Math.min(s, 1.6) + 2}'/>`;
    body += `<circle cx='${cx}' cy='${cy}' r='${r}' fill='none' stroke='${c}' stroke-width='${1.6 * Math.min(s, 1.6)}'/>`;
  }
  return svgImg(w, h, pad, pad, body, c);
}

function beamImg(c: string, s: number): Img {
  const bs = Math.min(s, 1.8), w = 2 * bs + 6, h = 19 * bs + 6, x = w / 2;
  const body = `<line x1='${x}' y1='3' x2='${x}' y2='${h - 3}' stroke='${OUTLINE}' stroke-width='${2 * bs + 2}' stroke-linecap='round'/>`
    + `<line x1='${x}' y1='3' x2='${x}' y2='${h - 3}' stroke='${c}' stroke-width='${2 * bs}' stroke-linecap='round' filter='url(#g)'/>`;
  return svgImg(w, h, x, h / 2, body, c);
}

export function cursorImages(p: CursorPrefs): Record<Mode, Img> | null {
  const { color: c, scale: s } = p;
  const text = beamImg(c, s);
  switch (p.style) {
    case "native": return null;
    case "arrow": return { default: arrowImg(c, s, false), link: arrowImg(c, s, true), text };
    case "dot": return { default: circleImg(c, s, { dot: 13 }), link: circleImg(c, s, { dot: 7, dotAlpha: .4, ring: 40 }), text };
    case "ring": return { default: circleImg(c, s, { ring: 40 }), link: circleImg(c, s, { ring: 40, dot: 6 }), text };
    case "cross": return { default: circleImg(c, s, { cross: 26, ring: 26, dotted: true }), link: circleImg(c, s, { cross: 26, ring: 30 }), text };
    case "lupa": default: return { default: circleImg(c, s, { dot: 7 }), link: circleImg(c, s, { dot: 7, dotAlpha: .35, ring: 40, handle: true }), text };
  }
}

const STYLE_ID = "seeker-cursor-css";
export function cursorCss(p: CursorPrefs): string {
  const im = cursorImages(p);
  if (!im) return "";
  const v = (i: Img, fb: string) => `${i.url} ${i.hx} ${i.hy}, ${fb} !important`;
  return `html.cursor-fx,html.cursor-fx *{cursor:${v(im.default, "auto")}}`
    + `html.cursor-fx :is(${INTERACTIVE}),html.cursor-fx :is(${INTERACTIVE}) *{cursor:${v(im.link, "pointer")}}`
    + `html.cursor-fx :is(${TEXTUAL}){cursor:${v(im.text, "text")}}`
    + `html.cursor-fx :is(:disabled,[aria-disabled=true]){cursor:${v(im.default, "not-allowed")}}`;
}

// Aplica num document (o principal ou o de um iframe same-origin).
function applyTo(doc: Document, p: CursorPrefs, css: string) {
  const root = doc.documentElement;
  if (!root) return;
  root.dataset.cursorStyle = p.style;
  root.style.setProperty("--cur-c1", p.color);
  root.style.setProperty("--cur-scale", String(p.scale));
  root.classList.toggle("cursor-fx", !!css);
  let tag = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!tag) {
    tag = doc.createElement("style");
    tag.id = STYLE_ID;
    (doc.head ?? root).appendChild(tag);
  }
  if (tag.textContent !== css) tag.textContent = css;
}

export function CursorFX() {
  useEffect(() => {
    let prefs = readCursorPrefs();
    let css = cursorCss(prefs);
    applyTo(document, prefs, css);

    // Iframes same-origin (canvas do editor, preview do site) têm CSS
    // próprio: injeta o mesmo <style> lá dentro a cada load.
    const frames = new Map<HTMLIFrameElement, () => void>();
    const wireFrame = (f: HTMLIFrameElement) => {
      try { if (f.contentDocument) applyTo(f.contentDocument, prefs, css); } catch { /* cross-origin */ }
    };
    const attach = (f: HTMLIFrameElement) => {
      if (frames.has(f)) return;
      const on = () => wireFrame(f);
      f.addEventListener("load", on);
      frames.set(f, () => f.removeEventListener("load", on));
      on();
    };
    document.querySelectorAll("iframe").forEach(attach);
    const watch = new MutationObserver((recs) => {
      for (const rec of recs) for (const node of rec.addedNodes) {
        if (node instanceof HTMLIFrameElement) attach(node);
        else if (node instanceof Element && node.firstElementChild) node.querySelectorAll("iframe").forEach(attach);
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });

    const onPrefs = (e: Event) => {
      prefs = (e as CustomEvent<CursorPrefs>).detail ?? readCursorPrefs();
      css = cursorCss(prefs);
      applyTo(document, prefs, css);
      frames.forEach((_, f) => wireFrame(f));
    };
    window.addEventListener(CURSOR_EVENT, onPrefs);

    return () => {
      window.removeEventListener(CURSOR_EVENT, onPrefs);
      watch.disconnect();
      frames.forEach((off) => off());
      document.documentElement.classList.remove("cursor-fx");
      document.getElementById(STYLE_ID)?.remove();
    };
  }, []);
  return null;
}
