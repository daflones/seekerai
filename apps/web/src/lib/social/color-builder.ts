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
  /** relação com a identidade existente: preservacao = âncora oficial
   *  exata, evolucao = família refinada (padrão), rebranding = livre. */
  modo?: "preservacao" | "evolucao" | "rebranding";
}

const wrap = (h: number) => ((h % 360) + 360) % 360;

/* ── Perfis OKLCH por intensidade ───────────────────────────────────── */
const CHROMA = { contida: 0.07, media: 0.11, vibrante: 0.16 } as const;
const SAT_L = { contida: [0.55, 0.68], media: [0.5, 0.66], vibrante: [0.45, 0.65] } as const;

/** O modelo pode emitir sinônimos/acentos fora do enum ("média", "alta",
 *  "moderada") — normaliza ou cai no default; sem isso `SAT_L[inten]` é
 *  undefined e o builder quebra com "reading '0'". */
const stripAcc = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const norm3 = <T extends string>(v: unknown, map: Record<string, T>, fb: T): T =>
  map[stripAcc(String(v ?? ""))] ?? fb;
const normInten = (v: unknown) => norm3(v, {
  contida: "contida", baixa: "contida", suave: "contida",
  media: "media", moderada: "media",
  vibrante: "vibrante", alta: "vibrante", intensa: "vibrante",
} as const, "media");
const normEst = (v: unknown) => norm3(v, {
  monocromatica: "monocromatica", monocromatico: "monocromatica",
  analoga: "analoga", analogo: "analoga",
  complementar: "complementar", complemento: "complementar", split: "complementar", triadica: "complementar",
  profunda: "profunda", profundo: "profunda", profundidade: "profunda",
  clara: "clara", claro: "clara",
} as const, "analoga");
const normModo = (v: unknown) => norm3(v, {
  preservacao: "preservacao", preservar: "preservacao", preservada: "preservacao",
  evolucao: "evolucao", evoluir: "evolucao", evolutiva: "evolucao",
  rebranding: "rebranding", rebrand: "rebranding", nova: "rebranding",
} as const, "evolucao");
const normNeu = (v: unknown): PaletteSpec["neutro"] | undefined => {
  const k = stripAcc(String(v ?? ""));
  if (k.includes("quent")) return "quente";
  if (k.includes("fri")) return "frio";
  if (k.includes("cromat")) return "cromatico";
  if (k.includes("acromat") || k.includes("neutro puro")) return "acromatico";
  return undefined;
};

/** Constrói cores{papel→hex}+auxiliares a partir da intenção.
 *  Garantias: fundo_escuro L≤0.32, fundo_claro L≥0.9, texto ≥4.5:1
 *  contra um dos fundos; matizes de destaque derivados da âncora. */
export function buildPalette(spec: PaletteSpec): {
  cores: Record<string, string>; auxiliares: string[]; funcoes: Record<string, string>;
} {
  const anc = normHex(spec.ancora) ?? "#5a6b66";
  const [aL, aC, aH] = oklch(anc);
  const inten = normInten(spec.intensidade);
  const est = normEst(spec.estrategia);
  const neutro = normNeu(spec.neutro);
  const modo = normModo(spec.modo);
  const C = CHROMA[inten];
  // Âncora refinada: croma alinhado à intensidade, luminosidade na
  // faixa de protagonismo — preserva o MATIZ da marca, não o amadorismo.
  // A estratégia afunda/clareia a primária (variação de profundidade,
  // nunca de matiz) — é o que diferencia "evolução" de "editorial".
  const estL = est === "profunda" ? -0.12 : est === "clara" ? 0.06 : 0;
  const pL = Math.min(Math.max(aL + estL, SAT_L[inten][0]), SAT_L[inten][1]);
  const pC = inten === "contida" ? Math.min(aC, C) : Math.max(Math.min(aC * 1.15, C), Math.min(aC, C));
  // Preservação = a cor oficial exata é a primária — sem refinamento.
  const primaria = modo === "preservacao" ? anc : cromHex(pL, pC, aH);
  const cores: Record<string, string> = { primaria };
  const hueDist = (x: number, y: number) => Math.min(Math.abs(x - y), 360 - Math.abs(x - y));

  // Secundária: SEMPRE da família da âncora — o contraste de matiz
  // mora no destaque, não na base. (Secundária complementar
  // dessaturada virava "malva-lama" fora da marca — o #87667C do V13-c.)
  if (est === "analoga") {
    const sec = cromHex(pL - 0.16, Math.max(pC * 0.8, 0.03), wrap(aH + 28));
    if (normHex(sec) !== primaria) cores.secundaria = sec;
  } else if (est === "complementar") {
    cores.secundaria = cromHex(Math.max(pL - 0.24, 0.3), Math.max(pC * 0.85, 0.04), wrap(aH - 8));
  } else if (est === "monocromatica") {
    cores.secundaria = cromHex(pL - 0.18, pC * 0.9, aH);
  } else if (est === "profunda") {
    cores.secundaria = cromHex(0.42, Math.max(pC * 0.8, 0.04), aH);
  } else if (est === "clara") {
    cores.secundaria = cromHex(0.78, Math.max(pC * 0.5, 0.02), aH);
  }

  // Fundos e texto são SUSTENTAÇÃO — neutros com presença própria, não
  // mais variações da família. A tinta da âncora entra em no máximo UM
  // neutro (o escuro); saturar escuro/texto com o matiz da marca era o
  // "verde-escuro estranho" (#003227 pântano) e o texto-verde (#00261E).
  // Referência: verde-carvão #213D39 é L~0.29, C~0.04 — cinza profundo
  // levemente tonalizado, não verde saturado escuro.
  const escH = neutro === "acromatico" ? 0 : neutro === "frio" ? 250 : aH;
  const escC = neutro === "acromatico" ? 0.008 : Math.min(Math.max(pC * 0.35, 0.02), 0.05);
  cores.fundo_escuro = cromHex(0.29, escC, escH);
  const claro: [number, number, number] =
    neutro === "acromatico" ? [0.965, 0.005, 0]
    : neutro === "frio" ? [0.96, 0.011, 250]
    : neutro === "cromatico" ? [0.945, Math.min(Math.max(pC * 0.2, 0.01), 0.016), aH]
    : [0.94, 0.03, 62]; // marfim quente — padrão
  cores.fundo_claro = cromHex(claro[0], claro[1], claro[2]);

  // Texto = grafite de leitura, quase acromático — NÃO é mais um verde
  // escuro; a ligação com a marca mora no fundo_escuro.
  const txtH = neutro === "cromatico" ? aH : neutro === "frio" ? 250 : 60;
  const txtC = neutro === "acromatico" ? 0.004 : neutro === "cromatico" ? 0.018 : 0.012;
  cores.texto = cromHex(0.25, txtC, txtH);

  // Destaque: só se pedido — TERROSO por construção (croma moderado,
  // L média): coral/areia/dourado, nunca neon. Direção do acento ou
  // complemento da âncora (+180°).
  const acHex = spec.acento ? normHex(spec.acento) : "";
  // Acentos na zona amarela pedem L alta e matiz na janela 70–92° —
  // acima de ~95° (chartreuse/oliva) e abaixo de 0.8 de L viram sujo;
  // a referência usa "dourado solar" #EBC36E (L=0.84, h=85).
  let acentoH = acHex ? oklch(acHex)[2] : wrap(aH + 195);
  // Destaque precisa de EIXO DE CONTRASTE: acento a <90° do matiz da
  // âncora é variação da família, não destaque (o #4D9B49 verde da V21).
  // A intenção era "ter acento" — a direção estava errada → complemento.
  const axDist = Math.min(Math.abs(acentoH - aH), 360 - Math.abs(acentoH - aH));
  if (spec.acento !== null && est !== "monocromatica" && axDist < 90) acentoH = wrap(aH + 195);
  const dourado = acentoH > 50 && acentoH < 120;
  const destL = dourado ? (inten === "contida" ? 0.76 : 0.82)
    : inten === "vibrante" ? 0.62 : 0.65;
  const destC = dourado ? 0.11
    : inten === "vibrante" ? 0.14 : inten === "contida" ? 0.08 : 0.11;
  const destH = dourado ? Math.min(Math.max(acentoH, 70), 92) : acentoH;
  if (acHex) {
    const dest = cromHex(destL, destC, destH);
    if (normHex(dest) !== primaria) cores.destaque = dest;
  } else if (spec.acento !== null && est !== "monocromatica") {
    // +195° (não +180°): o complemento exato de teal/verde cai em rosa
    // empoeirado; +15° puxa p/ coral-terroso/dourado — o acento da ref.
    const dest = cromHex(destL, destC, destH);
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

  // Auxiliares: UMA tinta clara da família (o "verde brisa" da
  // referência) + UM neutro de sustentação (areia/grafite médio).
  // Duas variações de família nos aux era parte do excesso monocromático.
  const auxiliares = [cromHex(0.84, Math.max(pC * 0.35, 0.02), aH)];
  const auxNeutro: [number, number, number] =
    neutro === "acromatico" ? [0.7, 0.006, 0]
    : neutro === "frio" ? [0.7, 0.018, 250]
    : neutro === "cromatico" ? [0.5, Math.max(pC * 0.6, 0.03), aH]
    : [0.72, 0.05, 55]; // areia quente
  auxiliares.push(cromHex(auxNeutro[0], auxNeutro[1], auxNeutro[2]));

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
    modo: p.modo as PaletteSpec["modo"],
  };
  if (!normHex(spec.ancora)) return { proposta: p, construida: false };
  const modo = normModo(spec.modo);
  spec.modo = modo;
  let out_realinhada = "";
  // Guarda de identidade: âncora longe de TODAS as oficiais cromáticas
  // (C>0.03 — branco/preto não são matiz) é reancorada na oficial mais
  // próxima; dentro da família, o matiz é preso ao oficial exato (mata
  // o drift teal→verde). Rebranding é livre por decisão declarada.
  const ofs = (oficiais ?? []).map(normHex).filter(Boolean)
    .filter((o) => oklch(o)[1] > 0.03);
  if (ofs.length && modo !== "rebranding") {
    const aH = oklch(normHex(spec.ancora))[2];
    const dists = ofs.map((o) => Math.min(Math.abs(oklch(o)[2] - aH), 360 - Math.abs(oklch(o)[2] - aH)));
    const minDist = Math.min(...dists);
    const nearest = ofs[dists.indexOf(minDist)];
    if (minDist > 75) {
      out_realinhada = `âncora ${spec.ancora} fora da identidade → ${nearest}`;
      spec.ancora = nearest;
    } else if (normHex(spec.ancora) !== nearest) {
      spec.ancora = nearest;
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
