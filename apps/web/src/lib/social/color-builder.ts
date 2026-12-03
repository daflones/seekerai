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
  const hueDist = (x: number, y: number) => Math.min(Math.abs(x - y), 360 - Math.abs(x - y));

  // Secundária: relação com a âncora por estratégia.
  if (est === "analoga") {
    const sec = cromHex(pL - 0.08, Math.max(pC * 0.75, 0.03), wrap(aH + 32));
    if (normHex(sec) !== primaria) cores.secundaria = sec;
  } else if (est === "complementar") {
    // Complemento SUAVE: croma baixo p/ não disputar com o destaque.
    cores.secundaria = cromHex(0.55, Math.max(pC * 0.35, 0.025), wrap(aH + 165));
  } else if (est === "monocromatica") {
    cores.secundaria = cromHex(pL - 0.18, pC * 0.9, aH);
  } else if (est === "profunda") {
    cores.secundaria = cromHex(0.42, Math.max(pC * 0.8, 0.04), aH);
  } else if (est === "clara") {
    cores.secundaria = cromHex(0.78, Math.max(pC * 0.5, 0.02), aH);
  }

  // Fundos: escuro cromático da família da âncora; claro quase-neutro
  // levemente tonalizado na direção da âncora.
  cores.fundo_escuro = cromHex(0.28, Math.min(Math.max(pC * 0.55, 0.03), 0.08), aH);
  const claroC = spec.neutro === "acromatico" ? 0.008 : Math.min(Math.max(pC * 0.25, 0.015), 0.035);
  const claroH = spec.neutro === "quente" ? wrap(aH + 30) : spec.neutro === "frio" ? wrap(aH - 30) : aH;
  cores.fundo_claro = cromHex(0.95, claroC, claroH);

  // Texto: escuro profundo quase-neutro na direção da âncora.
  cores.texto = cromHex(0.24, Math.min(Math.max(pC * 0.3, 0.015), 0.05), aH);

  // Destaque: só se pedido — direção do acento ou complemento da âncora.
  const acHex = spec.acento ? normHex(spec.acento) : "";
  if (acHex) {
    const dest = cromHex(inten === "vibrante" ? 0.62 : 0.58, CHROMA.vibrante, oklch(acHex)[2]);
    if (normHex(dest) !== primaria) cores.destaque = dest;
  } else if (spec.acento !== null && est !== "monocromatica") {
    const dest = cromHex(0.6, Math.max(CHROMA[inten] + 0.04, 0.1), wrap(aH + 150));
    if (normHex(dest) !== primaria) cores.destaque = dest;
  }

  // Dedup de eixos: acento e secundária no mesmo eixo de matiz viram
  // competição — a secundária desce p/ suporte neutro da família da
  // âncora (a falha "teal + malva + laranja" do V13-b).
  if (cores.secundaria && cores.destaque) {
    const sH = oklch(cores.secundaria)[2], dH = oklch(cores.destaque)[2];
    if (hueDist(sH, dH) < 50) {
      cores.secundaria = cromHex(0.55, Math.min(Math.max(pC * 0.3, 0.02), 0.05), aH);
    }
  }

  // Auxiliares: variações de suporte da família (meio-tom + tinta clara).
  const auxiliares = [
    cromHex(0.5, Math.max(pC * 0.6, 0.03), aH),
    cromHex(0.85, Math.max(pC * 0.35, 0.02), aH),
  ];

  // Funcoes derivadas do mapa FINAL (HEX pode dividir papéis).
  const PAPEL_F: Record<string, string> = {
    primaria: "dominante", secundaria: "apoio", destaque: "destaque",
    fundo_claro: "fundo_claro", fundo_escuro: "fundo_escuro", texto: "tipografica",
  };
  const funcoes: Record<string, string> = {};
  for (const [k, f] of Object.entries(PAPEL_F)) {
    const h = cores[k];
    if (h) funcoes[h] = funcoes[h] ? `${funcoes[h]}|${f}` : f;
  }
  auxiliares.forEach((h) => { funcoes[h] = funcoes[h] ? `${funcoes[h]}|apoio` : "apoio"; });
  return { cores, auxiliares, funcoes };
}

/** Converte a proposta do modelo (intenção) no formato final:
 *  substitui/sintetiza `cores`+`auxiliares`+`funcoes` pelo builder. */
export function materializeProposal(p: Record<string, unknown>, oficiais?: string[]): {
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
  let out_realinhada = "";
  // Guarda de identidade: âncora longe de TODAS as oficiais cromáticas
  // (C>0.03 — branco/preto não são matiz) é reancorada na oficial mais
  // próxima: a direção criativa fica, a cor volta p/ família da marca.
  const ofs = (oficiais ?? []).map(normHex).filter(Boolean)
    .filter((o) => oklch(o)[1] > 0.03);
  if (ofs.length) {
    const aH = oklch(normHex(spec.ancora))[2];
    const dists = ofs.map((o) => Math.min(Math.abs(oklch(o)[2] - aH), 360 - Math.abs(oklch(o)[2] - aH)));
    const minDist = Math.min(...dists);
    if (minDist > 75) {
      const nova = ofs[dists.indexOf(minDist)];
      out_realinhada = `âncora ${spec.ancora} fora da identidade → ${nova}`;
      spec.ancora = nova;
    }
  }
  const { cores, auxiliares, funcoes } = buildPalette(spec);
  const out: Record<string, unknown> = { ...p, cores, auxiliares, funcoes,
    _builder: { ancora: spec.ancora, estrategia: estOr(spec.estrategia), intensidade: intOr(spec.intensidade) } };
  if (out_realinhada) out.realinhada = out_realinhada;
  return { proposta: out, construida: true };
}
const estOr = (e: PaletteSpec["estrategia"]) => e ?? "analoga";
const intOr = (i: PaletteSpec["intensidade"]) => i ?? "media";
