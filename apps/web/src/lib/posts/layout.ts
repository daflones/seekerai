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
