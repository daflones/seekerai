// Contrato + helpers puros dos slides de post (sem JSX — testável direto
// no vitest; render.tsx consome daqui).

export interface PostSlide {
  kicker?: string;
  title: string;
  text?: string;
  badge?: string;
}

export interface PostPalette {
  bg: string;
  fg: string;
  accent: string;
}

export type PostLayout = "hero" | "split" | "minimal" | "cta";

// ── Spec editável ─────────────────────────────────────────────
// Cada elemento do slide é uma camada absoluta com retângulo em % do
// canvas (W=1080, H=1080/1350). O editor de posts move/redimensiona esses
// retângulos; o renderer satori usa exatamente os mesmos números — o
// preview do editor e o PNG exportado ficam idênticos.

export type ElId = "photo" | "brand" | "kicker" | "title" | "text" | "badge" | "foot";

export interface ElSpec {
  x?: number;            // % da largura
  y?: number;            // % da altura
  w?: number;            // % da largura (omitido = auto/conteúdo)
  h?: number;            // % da altura (só foto)
  size?: number;         // fonte em px no canvas 1080
  color?: string;        // override de cor
  weight?: number;       // 400-900
  align?: "left" | "center" | "right";
  hide?: boolean;
}

export interface ElRect {
  x: number; y: number; w?: number; h?: number; size: number; align?: "left" | "center" | "right";
}

export interface SlideSpec {
  layout: PostLayout;
  kicker?: string;
  title?: string;
  text?: string;
  badge?: string;
  photo?: string | null;   // URL (http/data:) da foto deste slide
  els?: Partial<Record<ElId, ElSpec>>;
}

export interface PostSpec {
  palette: PostPalette;
  slides: SlideSpec[];
}

/** Retângulos-padrão por layout — % do canvas. */
export const EL_DEFAULTS: Record<PostLayout, Partial<Record<ElId, ElRect>>> = {
  hero: {
    photo: { x: 0, y: 0, w: 100, h: 100, size: 0 },
    brand: { x: 6, y: 5, w: 46, size: 26 },
    foot: { x: 6, y: 94, w: 60, size: 26 },
    kicker: { x: 6, y: 66, w: 55, size: 26 },
    title: { x: 6, y: 71, w: 88, size: 76 },
    text: { x: 6, y: 84, w: 80, size: 34 },
    badge: { x: 74, y: 5, size: 34 },
  },
  split: {
    photo: { x: 0, y: 0, w: 100, h: 52, size: 0 },
    brand: { x: 6, y: 94, w: 60, size: 26 },
    kicker: { x: 6, y: 57, w: 55, size: 26 },
    title: { x: 6, y: 62, w: 88, size: 56 },
    text: { x: 6, y: 79, w: 82, size: 32 },
    badge: { x: 74, y: 4, size: 34 },
  },
  minimal: {
    brand: { x: 6, y: 5, w: 46, size: 26 },
    foot: { x: 6, y: 94, w: 60, size: 26 },
    kicker: { x: 6, y: 64, w: 55, size: 26 },
    title: { x: 6, y: 70, w: 88, size: 76 },
    text: { x: 6, y: 84, w: 80, size: 34 },
    badge: { x: 74, y: 5, size: 34 },
  },
  cta: {
    brand: { x: 25, y: 5, w: 50, size: 26, align: "center" },
    foot: { x: 6, y: 94, w: 60, size: 26 },
    kicker: { x: 15, y: 32, w: 70, size: 26, align: "center" },
    title: { x: 6, y: 40, w: 88, size: 72, align: "center" },
    text: { x: 10, y: 63, w: 80, size: 32, align: "center" },
    badge: { x: 74, y: 14, size: 34 },
  },
};

/** Retângulo final do elemento = padrão do layout + override do usuário. */
export function elRect(layout: PostLayout, id: ElId, els?: SlideSpec["els"]): ElRect | null {
  const base = EL_DEFAULTS[layout][id];
  const ov = els?.[id];
  if (ov?.hide) return null;
  if (!base && !ov) return null;
  const r = { ...(base ?? { x: 0, y: 0, size: 30 }), ...(ov ?? {}) };
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    x: clamp(r.x, -10, 110),
    y: clamp(r.y, -10, 110),
    w: r.w !== undefined ? clamp(r.w, 5, 120) : undefined,
    h: r.h !== undefined ? clamp(r.h, 5, 120) : undefined,
    size: clamp(r.size, 10, 160),
    align: r.align,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

export function sanitizePalette(raw: unknown): PostPalette {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = (v: unknown, fb: string) =>
    typeof v === "string" && HEX.test(v.trim()) ? v.trim() : fb;
  return {
    bg: pick(o.bg, "#171226"),
    fg: pick(o.fg, "#f6f1ff"),
    accent: pick(o.accent, "#ffc36b"),
  };
}

// Satori sem fonte extra só renderiza latim básico — emojis e glifos
// exóticos viram caixa vazia. Mantém letras acentuadas e pontuação comum.
export function cleanTxt(s: string | undefined, max = 220): string {
  if (!s) return "";
  return s
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\p{P}\p{Zs}$€£%&@+*/'".,:;!?()\-–—…°\n]/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
    .slice(0, max);
}

export function pickLayout(index: number, total: number, hasPhoto: boolean): PostLayout {
  if (!hasPhoto) return "minimal";
  if (index === 0) return "hero";
  if (total > 1 && index === total - 1) return "cta";
  return "split";
}

const NUM = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;

/** Monta o spec inicial a partir da copy da IA + fotos disponíveis. */
export function buildSpec(
  slides: PostSlide[], palette: PostPalette, photos: string[], formato: string,
): PostSpec {
  const carousel = formato === "carousel" && slides.length > 1;
  return {
    palette,
    slides: slides.slice(0, 8).map((s, i) => {
      const photo = photos.length
        ? (carousel ? photos[i % photos.length] : photos[0])
        : null;
      return {
        layout: pickLayout(i, slides.length, Boolean(photo)),
        kicker: cleanTxt(s.kicker, 60) || undefined,
        title: cleanTxt(s.title, 120) || s.title,
        text: cleanTxt(s.text, 260) || undefined,
        badge: cleanTxt(s.badge, 30) || undefined,
        photo,
      };
    }),
  };
}

/** Sanitiza o spec vindo do cliente antes de renderizar. */
export function sanitizeSpec(raw: unknown): PostSpec | null {
  const o = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!o || !Array.isArray(o.slides)) return null;
  const slides: SlideSpec[] = [];
  for (const s of o.slides.slice(0, 8)) {
    const so = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    const layout = so.layout === "hero" || so.layout === "split" || so.layout === "minimal" || so.layout === "cta"
      ? so.layout : "minimal";
    const els: SlideSpec["els"] = {};
    if (so.els && typeof so.els === "object") {
      for (const [k, v] of Object.entries(so.els as Record<string, unknown>)) {
        if (!["photo", "brand", "kicker", "title", "text", "badge", "foot"].includes(k)) continue;
        const e = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
        els[k as ElId] = {
          x: NUM(e.x, -10, 110), y: NUM(e.y, -10, 110),
          w: NUM(e.w, 5, 120), h: NUM(e.h, 5, 120),
          size: NUM(e.size, 10, 160),
          color: typeof e.color === "string" && HEX.test(e.color.trim()) ? e.color.trim() : undefined,
          weight: NUM(e.weight, 300, 900),
          align: e.align === "center" || e.align === "right" ? e.align : e.align === "left" ? "left" : undefined,
          hide: e.hide === true || undefined,
        };
      }
    }
    slides.push({
      layout,
      kicker: cleanTxt(typeof so.kicker === "string" ? so.kicker : undefined, 80) || undefined,
      title: cleanTxt(typeof so.title === "string" ? so.title : undefined, 160),
      text: cleanTxt(typeof so.text === "string" ? so.text : undefined, 320) || undefined,
      badge: cleanTxt(typeof so.badge === "string" ? so.badge : undefined, 40) || undefined,
      photo: typeof so.photo === "string" && /^(https?:|data:image\/)/.test(so.photo) ? so.photo : null,
      els: Object.keys(els).length ? els : undefined,
    });
  }
  if (!slides.length || !slides.some((s) => s.title || s.text)) return null;
  return { palette: sanitizePalette(o.palette), slides };
}
