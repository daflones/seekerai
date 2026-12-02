// Construção determinística de paletas em OKLCH — o modelo entrega
// INTENÇÃO (âncora, estratégia, intensidade, direção de acento) e este
// módulo gera os HEX com garantias por construção: fundo escuro é
// escuro, texto contrasta, matizes derivam da âncora real — nunca uma
// cor "de biblioteca de UI" tirada da memória do modelo.

import { normHex, oklch } from "./color-kit";

/* ── OKLCH → sRGB (inverso do hexToOklab de color-kit) ─────────────── */
function oklchToHex(L: number, C: number, h: number): string {
  const a = C * Math.cos(h * Math.PI / 180);
  const b = C * Math.sin(h * Math.PI / 180);
  const l = L + 0.3963377774 * a + 0.2158037573 * b;
  const m = L - 0.1055613458 * a - 0.0638541728 * b;
  const s = L - 0.0894841775 * a - 1.2914855480 * b;
  const [l3, m3, s3] = [l * l * l, m * m * m, s * s * s];
  const rgb = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3,
  ];
  const gam = (c: number) =>
    Math.round(Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)) * 255);
  const clamp = (c: number) => Math.min(1, Math.max(0, c));
  const fixed = rgb.map((c) => gam(clamp(c)));
  return `#${fixed.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** OKLCH→HEX com clamp de croma — reduz C até a cor caber no gamut sRGB. */
function cromHex(L: number, C: number, h: number): string {
  for (let c = C; c >= 0; c -= 0.005) {
    const hex = oklchToHex(L, c, h);
    const [l2, c2] = oklch(hex);
    if (Math.abs(l2 - L) < 0.02) return hex; // coube sem distorcer L
  }
  return oklchToHex(L, 0, h);
}

/* ── Especificação de intenção (o que o modelo escreve) ─────────────── */
export interface PaletteSpec {
  /** HEX âncora — identificada na marca OU matiz escolhido pelo modelo. */
  ancora: string;
  /** direção do acento: hex/matiz ou null (sem acento). */
  acento?: string | null;
  /** estratégia de relação cromática. */
  estrategia?: "monocromatica" | "analoga" | "complementar" | "profunda" | "clara";
  /** saturação alvo da identidade. */
  intensidade?: "contida" | "media" | "vibrante";
  /** inclinação dos neutros. */
  neutro?: "quente" | "frio" | "cromatico" | "acromatico";
}

const wrap = (h: number) => ((h % 360) + 360) % 360;

/* ── Perfis OKLCH por intensidade ───────────────────────────────────── */
const CHROMA = { contida: 0.07, media: 0.11, vibrante: 0.16 };
const SAT_L = { contida: [0.55, 0.68], media: [0.5, 0.66], vibrante: [0.45, 0.65] };

/** Constrói cores{papel→hex}+auxiliares a partir da intenção.
 *  Garantias: fundo_escuro L≤0.32, fundo_claro L≥0.9, texto ≥4.5:1
 *  contra um dos fundos; matizes de destaque derivados da âncora. */
export function buildPalette(spec: PaletteSpec): {
  cores: Record<string, string>; auxiliares: string[]; funcoes: Record<string, string>;
} {
  const anc = normHex(spec.ancora) ?? "#5a6b66";
  const [aL, aC, aH] = oklch(anc);
  const inten = spec.intensidade ?? "media";
  const est = spec.estrategia ?? "analoga";
  const C = CHROMA[inten];
  // Âncora refinada: croma alinhado à intensidade, luminosidade na
  // faixa de protagonismo — preserva o MATIZ da marca, não o amadorismo.
  const pL = Math.min(Math.max(aL, SAT_L[inten][0]), SAT_L[inten][1]);
  const pC = inten === "contida" ? Math.min(aC, C) : Math.max(Math.min(aC * 1.15, C), Math.min(aC, C));
  const primaria = cromHex(pL, pC, aH);
  const cores: Record<string, string> = { primaria };
  const funcoes: Record<string, string> = { [primaria]: "dominante" };
  const neutroH = spec.neutro === "acromatico" ? aH : aH;

  // Secundária: relação com a âncora por estratégia.
  if (est === "analoga") {
    const h2 = wrap(aH + 32);
    const sec = cromHex(pL - 0.08, Math.max(pC * 0.75, 0.03), h2);
    if (normHex(sec) !== primaria) { cores.secundaria = sec; funcoes[sec] = "apoio"; }
  } else if (est === "complementar") {
    const sec = cromHex(pL - 0.04, Math.max(pC * 0.55, 0.03), wrap(aH + 165));
    cores.secundaria = sec; funcoes[sec] = "apoio";
  } else if (est === "monocromatica") {
    const sec = cromHex(pL - 0.18, pC * 0.9, aH);
    cores.secundaria = sec; funcoes[sec] = "apoio";
  } else if (est === "profunda") {
    const sec = cromHex(0.42, Math.max(pC * 0.8, 0.04), aH);
    cores.secundaria = sec; funcoes[sec] = "apoio";
  } else if (est === "clara") {
    const sec = cromHex(0.78, Math.max(pC * 0.5, 0.02), aH);
    cores.secundaria = sec; funcoes[sec] = "apoio";
  }

  // Fundos: escuro cromático da família da âncora; claro quase-neutro
  // levemente tonalizado na direção da âncora.
  const escuro = cromHex(0.28, Math.min(Math.max(pC * 0.55, 0.03), 0.08), aH);
  cores.fundo_escuro = escuro; funcoes[escuro] = (funcoes[escuro] ? funcoes[escuro] + "|" : "") + "fundo_escuro";
  const claroC = spec.neutro === "acromatico" ? 0.008 : Math.min(Math.max(pC * 0.25, 0.015), 0.035);
  const claroH = spec.neutro === "quente" ? wrap(aH + 30) : spec.neutro === "frio" ? wrap(aH - 30) : neutroH;
  const claro = cromHex(0.95, claroC, claroH);
  cores.fundo_claro = claro; funcoes[claro] = (funcoes[claro] ? funcoes[claro] + "|" : "") + "fundo_claro";

  // Texto: escuro profundo quase-neutro na direção da âncora.
  const texto = cromHex(0.24, Math.min(Math.max(pC * 0.3, 0.015), 0.05), aH);
  cores.texto = texto; funcoes[texto] = (funcoes[texto] ? funcoes[texto] + "|" : "") + "tipografica";

  // Destaque: só se pedido — direção do acento ou complemento da âncora.
  const acHex = spec.acento ? normHex(spec.acento) : "";
  if (acHex) {
    const [, , acH] = oklch(acHex);
    const dest = cromHex(inten === "vibrante" ? 0.62 : 0.58, CHROMA.vibrante, acH);
    if (normHex(dest) !== primaria) { cores.destaque = dest; funcoes[dest] = "destaque"; }
  } else if (spec.acento !== null && est !== "monocromatica") {
    // acento omitido (undefined) → o builder decide: complemento suave.
    const dest = cromHex(0.6, Math.max(CHROMA[inten] + 0.04, 0.1), wrap(aH + 150));
    if (normHex(dest) !== primaria) { cores.destaque = dest; funcoes[dest] = "destaque"; }
  }

  // Auxiliares: variações de suporte da família (meio-tom + tinta clara).
  const auxiliares = [
    cromHex(0.5, Math.max(pC * 0.6, 0.03), aH),
    cromHex(0.85, Math.max(pC * 0.35, 0.02), aH),
  ];
  auxiliares.forEach((h) => { funcoes[h] = "apoio"; });
  return { cores, auxiliares, funcoes };
}

/** Converte a proposta do modelo (intenção) no formato final:
 *  substitui/sintetiza `cores`+`auxiliares`+`funcoes` pelo builder. */
export function materializeProposal(p: Record<string, unknown>): {
  proposta: Record<string, unknown>; construida: boolean;
} {
  const spec: PaletteSpec = {
    ancora: String(p.ancora ?? (p.cores as Record<string, unknown> | undefined)?.primaria ?? ""),
    acento: p.acento === null ? null : (p.acento as string | undefined)
      ?? (p.cores as Record<string, unknown> | undefined)?.destaque as string | undefined,
    estrategia: p.estrategia as PaletteSpec["estrategia"]
      ?? (p.harmonia as PaletteSpec["estrategia"] | undefined),
    intensidade: p.intensidade as PaletteSpec["intensidade"],
    neutro: p.neutro as PaletteSpec["neutro"],
  };
  if (!normHex(spec.ancora)) return { proposta: p, construida: false };
  const { cores, auxiliares, funcoes } = buildPalette(spec);
  return {
    proposta: { ...p, cores, auxiliares, funcoes,
      _builder: { ancora: spec.ancora, estrategia: estOr(spec.estrategia), intensidade: intOr(spec.intensidade) } },
    construida: true,
  };
}
const estOr = (e: PaletteSpec["estrategia"]) => e ?? "analoga";
const intOr = (i: PaletteSpec["intensidade"]) => i ?? "media";
