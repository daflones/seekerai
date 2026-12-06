// Social Studio — modelo de composição por camadas (ArtSpec).
// Cada slide é uma lista ordenada de camadas absolutas em % do canvas
// (1080 de base). O mesmo spec alimenta o editor DOM, o render satori
// (PNG) e as checagens determinísticas de qualidade — puro, testável.

export const CANVAS_W = 1080;

// Provedores/CDNs às vezes rotulam JPEG como image/png — o satori
// decodifica pelo MIME declarado e a camada some no render. O MIME
// real sai dos magic bytes, nunca do rótulo recebido.
export function sniffImageMime(buf: Uint8Array): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
    && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return "image/webp";
  if (buf.length >= 6 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif";
  return null;
}

/** Detecta o MIME real de uma data URL de imagem; devolve o rótulo se não reconhecer. */
export function sniffDataUrlMime(dataUrl: string, fallback: string): string {
  const m = dataUrl.match(/^data:(image\/[a-z0-9+.-]+);base64,(.{0,88})/i);
  if (!m) return fallback;
  try {
    const bin = atob(m[2]);
    return sniffImageMime(Uint8Array.from(bin, (c) => c.charCodeAt(0))) ?? m[1] ?? fallback;
  } catch { return fallback; }
}
export type SocialFormat = "feed" | "portrait" | "story" | "carousel" | "reels_cover";
export const SOCIAL_FORMATS: SocialFormat[] = ["feed", "portrait", "story", "carousel", "reels_cover"];

export function canvasSize(formato: string, slideCount = 1): { w: number; h: number } {
  const f = formato === "carousel" ? "feed" : formato;
  const w = CANVAS_W;
  const h = f === "portrait" ? 1350 : f === "story" || f === "reels_cover" ? 1920 : 1080;
  void slideCount;
  return { w, h };
}

export interface ArtPalette {
  bg: string;
  fg: string;
  accent: string;
  muted?: string;
  surface?: string;
}

export type ArtLayerType = "text" | "image" | "shape";

export interface ArtLayer {
  id: string;
  type: ArtLayerType;
  name?: string;
  // Retângulo em % do canvas (w/h omitidos = conteúdo/auto).
  x: number;
  y: number;
  w?: number;
  h?: number;
  rotation?: number;        // graus, ±30
  opacity?: number;         // 0..1
  hidden?: boolean;
  locked?: boolean;
  aiEdit?: boolean;         // texto liberado pra ajuste pela IA no refine
  conf?: number;            // confiança da extração (0..1 — layerize/ocr)
  group?: string;           // grupo semântico (título com runs mistos etc.)
  elementId?: string;       // elemento detectado que originou a camada
  // texto
  text?: string;
  role?: "brand" | "kicker" | "title" | "subtitle" | "body" | "badge" | "cta" | "foot";
  font?: string;            // chave de ART_FONTS
  size?: number;            // px no canvas 1080
  weight?: number;          // 300..900
  italic?: boolean;
  color?: string;
  align?: "left" | "center" | "right";
  lineHeight?: number;      // razão (1.1 etc.)
  letterSpacing?: number;   // px @1080
  uppercase?: boolean;
  textShadow?: string;      // "x y blur color" — sombra do próprio texto
  // imagem
  src?: string;
  fit?: "cover" | "contain";
  // forma
  shape?: "rect" | "pill" | "circle" | "line";
  fill?: string;            // #hex | linear-gradient(...) | rgba()
  borderColor?: string;
  borderWidth?: number;     // px @1080
  radius?: number;          // px @1080 (pill/circle ignoram)
  shadow?: string;          // "x y blur color"
}

export interface ArtSlide {
  bg?: string;
  layers: ArtLayer[];
}

export interface ArtSpec {
  v: 1;
  palette: ArtPalette;
  slides: ArtSlide[];
}

// ── Sanitização ──────────────────────────────────────────────

const HEX = /^#[0-9a-f]{3,8}$/i;
const GRAD = /^linear-gradient\(\s*\d{1,3}deg\s*,[^)]{4,160}\)$/i;
const RGBA = /^rgba?\(\s*[\d.,%\s]+\)$/i;

export function safeFill(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  if (HEX.test(s) || GRAD.test(s) || RGBA.test(s)) return s.slice(0, 200);
  return undefined;
}

/** #rrggbbaa → rgba() — o parser de gradiente do satori não aceita hex com alpha. */
export function normFill(v: string | undefined): string | undefined {
  if (!v) return v;
  return v.replace(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\b/gi,
    (_m, r: string, g: string, b: string, a: string) =>
      `rgba(${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(b, 16)},${(parseInt(a, 16) / 255).toFixed(3).replace(/0+$/, "").replace(/\.$/, "") || "0"})`);
}

const NUM = (v: unknown, lo: number, hi: number, fb?: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb;
const TXT = (v: unknown, max = 600) =>
  typeof v === "string" ? v.normalize("NFKC")
    .replace(/[^\p{L}\p{N}\p{P}\p{Zs}$€£%&@+*/'".,:;!?()\-–—…°\n]/gu, "")
    .replace(/[ \t]{2,}/g, " ").trim().slice(0, max) || undefined : undefined;
const ALIGN = (v: unknown): ArtLayer["align"] =>
  v === "center" || v === "right" ? v : v === "left" ? "left" : undefined;
const ROLE = (v: unknown): ArtLayer["role"] =>
  ["brand", "kicker", "title", "subtitle", "body", "badge", "cta", "foot"].includes(String(v))
    ? (v as ArtLayer["role"]) : undefined;
const SHADOW = (v: unknown): string | undefined => {
  if (typeof v !== "string") return undefined;
  const m = v.trim().match(/^(-?\d{1,3})\s+(-?\d{1,3})\s+(\d{1,3})\s+(.{1,60})$/);
  return m && safeFill(m[4]) ? `${m[1]} ${m[2]} ${m[3]} ${m[4]}` : undefined;
};
const IMG = (v: unknown): string | undefined =>
  typeof v === "string" && /^(https?:|data:image\/|\/)/.test(v) && v.length < 4000 ? v : undefined;

let lid = 0;
const nid = () => `l${++lid}`;

export function sanitizeLayer(raw: unknown): ArtLayer | null {
  const o = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!o) return null;
  const type: ArtLayerType = o.type === "image" || o.type === "shape" ? o.type : "text";
  const layer: ArtLayer = {
    id: typeof o.id === "string" && /^[a-z0-9_-]{1,40}$/i.test(o.id) ? o.id : nid(),
    type,
    name: TXT(o.name, 60),
    x: NUM(o.x, -20, 120, 0)!,
    y: NUM(o.y, -20, 120, 0)!,
    w: NUM(o.w, 2, 140),
    h: NUM(o.h, 1, 140),
    rotation: NUM(o.rotation, -30, 30),
    opacity: NUM(o.opacity, 0, 1),
    hidden: o.hidden === true || undefined,
    locked: o.locked === true || undefined,
    aiEdit: o.aiEdit === true || undefined,
    group: TXT(o.group, 60),
    elementId: TXT(o.elementId, 60),
  };
  if (type === "text") {
    layer.text = TXT(o.text, 600);
    layer.role = ROLE(o.role);
    layer.font = TXT(o.font, 40);
    layer.size = NUM(o.size, 10, 220, 36);
    layer.weight = NUM(o.weight, 300, 900);
    layer.italic = o.italic === true || undefined;
    layer.color = safeFill(o.color);
    layer.align = ALIGN(o.align);
    layer.lineHeight = NUM(o.lineHeight, 0.9, 2.4);
    layer.letterSpacing = NUM(o.letterSpacing, -4, 30);
    layer.uppercase = o.uppercase === true || undefined;
    layer.textShadow = SHADOW(o.textShadow);
    if (!layer.text) return null;
  } else if (type === "image") {
    layer.src = IMG(o.src);
    layer.fit = o.fit === "contain" ? "contain" : "cover";
    layer.radius = NUM(o.radius, 0, 500);
    layer.borderColor = safeFill(o.borderColor);
    layer.borderWidth = NUM(o.borderWidth, 0, 40);
    layer.shadow = SHADOW(o.shadow);
    if (!layer.src) return null;
  } else {
    layer.shape = o.shape === "pill" || o.shape === "circle" || o.shape === "line" ? o.shape : "rect";
    layer.fill = safeFill(o.fill);
    layer.borderColor = safeFill(o.borderColor);
    layer.borderWidth = NUM(o.borderWidth, 0, 40);
    layer.radius = NUM(o.radius, 0, 500);
    layer.shadow = SHADOW(o.shadow);
  }
  return layer;
}

export function sanitizePalette(raw: unknown): ArtPalette {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = (v: unknown, fb: string) => safeFill(v) ?? fb;
  return {
    bg: pick(o.bg, "#171226"),
    fg: pick(o.fg, "#f6f1ff"),
    accent: pick(o.accent, "#ffc36b"),
    muted: safeFill(o.muted),
    surface: safeFill(o.surface),
  };
}

export function sanitizeSpec(raw: unknown): ArtSpec | null {
  const o = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!o || !Array.isArray(o.slides)) return null;
  const slides: ArtSlide[] = [];
  for (const s of o.slides.slice(0, 10)) {
    const so = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    const layers = (Array.isArray(so.layers) ? so.layers : [])
      .map(sanitizeLayer).filter((l): l is ArtLayer => Boolean(l)).slice(0, 40);
    slides.push({ bg: safeFill(so.bg), layers });
  }
  if (!slides.length) return null;
  return { v: 1, palette: sanitizePalette(o.palette), slides };
}

// ── Checagens determinísticas de qualidade ───────────────────

export interface ArtIssue {
  code: "text_out" | "text_overlap" | "low_contrast" | "empty" | "unsafe_zone"
    | "img_missing" | "too_small" | "too_many_layers";
  layer?: string;
  detail: string;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#([0-9a-f]{3,8})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length < 6) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function luminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;
  const lin = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Primeira cor sólida encontrada num fill (hex direto ou parada de gradiente). */
function fillColor(fill: string | undefined, fb: string): string {
  if (!fill) return fb;
  const h = fill.match(/#[0-9a-f]{3,8}/i);
  if (h) return h[0];
  const rgb = fill.match(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i);
  if (rgb) {
    return `#${[rgb[1], rgb[2], rgb[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
  }
  return fb;
}

const rect = (l: ArtLayer, est = false) => ({
  x: l.x, y: l.y,
  w: l.w ?? (est ? 40 : undefined), h: l.h ?? (est ? 12 : undefined),
});

function intersects(a: { x: number; y: number; w?: number; h?: number }, b: { x: number; y: number; w?: number; h?: number }): boolean {
  const aw = a.w ?? 40, ah = a.h ?? 12, bw = b.w ?? 40, bh = b.h ?? 12;
  return a.x < b.x + bw && a.x + aw > b.x && a.y < b.y + bh && a.y + ah > b.y;
}

function overlapRatio(a: ReturnType<typeof rect>, b: ReturnType<typeof rect>): number {
  const aw = a.w ?? 40, ah = a.h ?? 12, bw = b.w ?? 40, bh = b.h ?? 12;
  const ox = Math.max(0, Math.min(a.x + aw, b.x + bw) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + ah, b.y + bh) - Math.max(a.y, b.y));
  const inter = ox * oy;
  const smaller = Math.min(aw * ah, bw * bh);
  return smaller > 0 ? inter / smaller : 0;
}

// Story/Reels: UI do Instagram cobre topo e base — texto fora da zona
// segura perde legibilidade. Feed: margem de 4% nas bordas.
const SAFE = { story: { top: 12, bottom: 18 }, reels_cover: { top: 12, bottom: 18 } };

export function checkArt(spec: ArtSpec, formato: string): ArtIssue[] {
  const issues: ArtIssue[] = [];
  const safe = SAFE[formato as keyof typeof SAFE];
  for (const [si, slide] of spec.slides.entries()) {
    const tag = spec.slides.length > 1 ? `slide ${si + 1}: ` : "";
    const visible = slide.layers.filter((l) => !l.hidden);
    if (!visible.some((l) => l.type === "text")) {
      issues.push({ code: "empty", detail: `${tag}sem nenhum texto` });
    }
    if (visible.length > 24) {
      issues.push({ code: "too_many_layers", detail: `${tag}${visible.length} camadas (máx. recomendado 24)` });
    }
    const texts = visible.filter((l) => l.type === "text");
    for (const [i, l] of visible.entries()) {
      const r = rect(l, l.type === "text");
      if (l.type === "text") {
        if ((l.size ?? 36) < 14) issues.push({ code: "too_small", layer: l.id, detail: `${tag}texto muito pequeno (${Math.round(l.size ?? 0)}px)` });
        const w = r.w ?? 40;
        if (r.x < -2 || r.x + w > 102 || r.y < -2 || r.y + (r.h ?? 10) > 102) {
          issues.push({ code: "text_out", layer: l.id, detail: `${tag}texto fora da área visível` });
        }
        if (safe) {
          const estH = r.h ?? Math.max(4, (l.size ?? 36) / 10.8);
          if (r.y < safe.top || r.y + estH > 100 - safe.bottom) {
            issues.push({ code: "unsafe_zone", layer: l.id, detail: `${tag}texto na zona coberta pela interface do app` });
          }
        }
        // Contraste: fundo efetivo = camada de forma/imagem mais alta sob
        // o texto que o cobre; senão, bg do slide/paleta.
        let bg = fillColor(slide.bg, spec.palette.bg);
        for (let j = i - 1; j >= 0; j--) {
          const under = visible[j];
          if (under.type === "text") continue;
          if (intersects(rect(under, false), rect(l, true))) {
            bg = under.type === "shape" ? fillColor(under.fill, bg) : bg;
            if (under.type === "shape") break;
          }
        }
        const fg = l.color ?? spec.palette.fg;
        const ratio = contrastRatio(fg.startsWith("#") ? fg : spec.palette.fg, bg.startsWith("#") ? bg : spec.palette.bg);
        const min = (l.size ?? 36) >= 44 ? 2.2 : 3.0;
        if (ratio < min) {
          issues.push({ code: "low_contrast", layer: l.id, detail: `${tag}contraste ${ratio.toFixed(1)} (mín. ${min})` });
        }
        // Sobreposição texto×texto — rótulos curtos (badge) toleram menos.
        for (const t of texts) {
          if (t === l || t.id < l.id) continue;
          if (overlapRatio(rect(l, true), rect(t, true)) > 0.45) {
            issues.push({ code: "text_overlap", layer: l.id, detail: `${tag}textos sobrepostos` });
          }
        }
      } else if (l.type === "image" && !l.src) {
        issues.push({ code: "img_missing", layer: l.id, detail: `${tag}imagem sem fonte` });
      }
    }
  }
  // Deduplica por código+layer.
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = `${i.code}:${i.layer ?? ""}:${i.detail}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ── Composição de fallback ───────────────────────────────────
// Quando o Art Director falha ou devolve layers vagas, monta um layout
// editorial simples com a copy disponível — nunca arte vazia.

export function fallbackSpec(input: {
  brand: string;
  title?: string;
  subtitle?: string;
  body?: string;
  badge?: string;
  cta?: string;
  photo?: string | null;
  palette: ArtPalette;
  formato?: string;
  slideIndex?: number;
  slideTotal?: number;
}): ArtSpec {
  const { palette: p, formato = "feed" } = input;
  const isStory = formato === "story" || formato === "reels_cover";
  const top = isStory ? 16 : 6;
  const bottom = isStory ? 78 : 88;
  const layers: ArtLayer[] = [];
  let z = 0;
  const add = (l: ArtLayer) => { layers.push(l); z++; };
  if (input.photo) {
    add({ id: `bg${z}`, type: "image", name: "Foto", src: input.photo, x: 0, y: 0, w: 100, h: 100, opacity: 0.5 });
    add({ id: `veil${z}`, type: "shape", name: "Véu", shape: "rect", x: 0, y: 0, w: 100, h: 100,
      fill: `linear-gradient(180deg, ${p.bg}22 0%, ${p.bg}00 34%, ${p.bg}cc 78%, ${p.bg}f2 100%)` });
  }
  add({ id: `brand${z}`, type: "text", name: "Marca", role: "brand", text: input.brand, x: 7, y: top, w: 60, size: 24, weight: 700, color: p.accent, uppercase: true, letterSpacing: 3 });
  let y = isStory ? 56 : 62;
  if (input.badge) {
    add({ id: `badge${z}`, type: "shape", name: "Selo", shape: "pill", x: 7, y: y - 8, w: 26, h: 4.4, fill: p.accent });
    add({ id: `badget${z}`, type: "text", name: "Selo texto", role: "badge", text: input.badge, x: 9.5, y: y - 7.4, w: 22, size: 22, weight: 800, color: p.bg, align: "center", uppercase: true });
    y += 6;
  }
  add({ id: `title${z}`, type: "text", name: "Título", role: "title", text: input.title ?? input.brand, x: 7, y, w: 86, size: 74, weight: 800, color: p.fg, lineHeight: 1.08 });
  y += input.subtitle ? 22 : 0;
  if (input.subtitle) {
    add({ id: `sub${z}`, type: "text", name: "Subtítulo", role: "subtitle", text: input.subtitle, x: 7, y, w: 78, size: 32, weight: 500, color: p.accent, lineHeight: 1.3 });
    y += 10;
  }
  if (input.body) {
    add({ id: `body${z}`, type: "text", name: "Texto", role: "body", text: input.body, x: 7, y: Math.min(y + 4, bottom - 10), w: 78, size: 28, weight: 400, color: p.muted ?? `${p.fg}cc`, lineHeight: 1.45 });
  }
  if (input.cta) {
    add({ id: `ctab${z}`, type: "shape", name: "Botão", shape: "pill", x: 7, y: bottom, w: 34, h: 5.4, fill: p.accent });
    add({ id: `ctat${z}`, type: "text", name: "CTA", role: "cta", text: input.cta, x: 7, y: bottom + 1.1, w: 34, size: 26, weight: 800, color: p.bg, align: "center", uppercase: true });
  }
  return { v: 1, palette: p, slides: [{ bg: p.bg, layers }] };
}
