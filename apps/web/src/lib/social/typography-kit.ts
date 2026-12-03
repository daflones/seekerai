// Normalização do bloco `fontes` do Brand Kit — client-safe (sem
// server-only) porque a UI deriva os mesmos campos ao trocar de
// proposta/editar famílias. Reexportado por brandkit-prompts.ts.

import { FONT_CATALOG } from "./typography-catalog";

const CAT_BY_NAME = new Map(FONT_CATALOG.map((f) => [f.nome.toLowerCase(), f]));

/** Descrição VISUAL de uma família do catálogo — o que um modelo de
 * imagem precisa saber além do nome (contraste, x-altura, classe,
 * personalidade, cuidado de uso). Fallback: o próprio nome. */
export function familyVisualDesc(nome: string): string {
  const f = CAT_BY_NAME.get(nome.trim().toLowerCase());
  if (!f) return nome;
  return `${f.nome} (${f.classe}; ${f.personalidade.slice(0, 3).join("/")}; ` +
    `contraste ${f.contraste_tracos}, x-altura ${f.x_altura}, ` +
    `expressividade ${f.expressividade}/5; ${f.cuidado})`;
}

/** Digest compacto (~1k chars) da identidade tipográfica APROVADA para
 * o diretor de arte — substitui o JSON cru truncado. Carrega famílias,
 * pesos reais, sistema por função, personalidade e aparência — a parte
 * da identidade que o nome da fonte não transmite. */
export function typoDigestForAD(fontes: Record<string, unknown>): string {
  if (!fontes || typeof fontes !== "object") return "";
  const props = Array.isArray(fontes.propostas)
    ? fontes.propostas.filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    : [];
  const sel = Number(fontes.selecionada);
  const rec = Number(fontes.recomendada);
  const idx = Number.isInteger(sel) && sel >= 0 && sel < props.length ? sel
    : Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
  const p = props[idx] ?? {};
  const titulo = String(p.titulo ?? fontes.titulo ?? "").trim();
  if (!titulo) return "";
  const texto = String(p.texto ?? fontes.texto ?? titulo).trim() || titulo;
  const pesos = (p.pesos ?? fontes.pesos ?? {}) as Record<string, unknown>;
  const sistema = (p.sistema ?? fontes.sistema ?? {}) as Record<string, unknown>;
  const sysTxt = Object.entries(sistema)
    .filter(([, v]) => typeof v === "string" && v.trim())
    .map(([k, v]) => `${k}=${String(v).slice(0, 80)}`).join("; ");
  const aparencia = p.aparencia_imagem ?? fontes.aparencia_imagem;
  return [
    "IDENTIDADE TIPOGRÁFICA APROVADA (obrigatória — não substituir):",
    `títulos: ${familyVisualDesc(titulo)} — peso ${String(pesos.titulo ?? "400")}`,
    texto !== titulo ? `textos: ${familyVisualDesc(texto)} — peso ${String(pesos.texto ?? "400")}` : "família única em todos os papéis",
    sysTxt ? `sistema por função: ${sysTxt}` : "",
    typeof fontes.personalidade === "string" ? `personalidade: ${String(fontes.personalidade).slice(0, 120)}` : "",
    typeof aparencia === "string" ? `aparência tipográfica: ${String(aparencia).slice(0, 400)}` : "",
    "REGRAS: use EXATAMENTE estas famílias e pesos — proibido trocar por",
    "substitutas ou inventar famílias; caixa alta e peso só conforme o",
    "sistema acima; sem sombra/contorno/gradiente/3D como padrão.",
  ].filter(Boolean).join("\n");
}

/**
 * Garante `selecionada`, deriva os campos legados (titulo/texto/pesos/
 * hierarquia/justificativa/sistema/aparencia_imagem) da proposta
 * vigente e registra histórico. Idempotente.
 */
export function normalizeKitFonts(
  fontes: Record<string, unknown>,
  origem: "geracao" | "alternativas" | "selecao" | "edicao-manual" = "geracao",
): Record<string, unknown> {
  const out = { ...fontes };
  const props = Array.isArray(out.propostas)
    ? (out.propostas as Record<string, unknown>[]).filter((p) => p && typeof p === "object")
    : [];
  if (props.length) {
    out.propostas = props;
    const rec = Number(out.recomendada);
    const sel = Number(out.selecionada);
    const idx = Number.isInteger(sel) && sel >= 0 && sel < props.length
      ? sel
      : Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
    out.selecionada = idx;
    out.recomendada = Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
    const p = props[idx];
    if (typeof p.titulo === "string") out.titulo = p.titulo;
    out.texto = typeof p.texto === "string" && p.texto.trim() ? p.texto : out.titulo;
    if (p.pesos && typeof p.pesos === "object") out.pesos = p.pesos;
    if (typeof p.hierarquia === "string") out.hierarquia = p.hierarquia;
    if (typeof p.justificativa === "string") out.justificativa = p.justificativa;
    if (p.sistema && typeof p.sistema === "object") out.sistema = p.sistema;
    if (typeof p.personalidade === "string") out.personalidade = p.personalidade;
    if (typeof p.aparencia_imagem === "string") out.aparencia_imagem = p.aparencia_imagem;
    if (p.avaliacao && typeof p.avaliacao === "object") out.avaliacao = p.avaliacao;
  }
  const hist = Array.isArray(out.historico) ? out.historico as unknown[] : [];
  out.historico = [...hist, { quando: new Date().toISOString(), origem }].slice(-20);
  return out;
}

/** Família efetiva de um papel (titulo/texto) numa proposta —
 * texto:null = sistema de família única. */
export function proposalFamily(p: Record<string, unknown>, papel: "titulo" | "texto"): string {
  const t = typeof p.titulo === "string" ? p.titulo : "";
  const x = typeof p.texto === "string" ? p.texto : "";
  return papel === "titulo" ? t : (x || t);
}

/* ── Sistema tipográfico por função ───────────────────────────
 * Formato serializado nas propostas: "Família/peso/estilo/entrelinha/
 * tracking/caixa" — ex.: "Lora/400/itálico/1.15/0.03/normal".
 * O studio expõe esses campos identificados e editáveis. */

export interface SysSpec {
  familia: string;
  peso: string;
  estilo: string;     // "normal" | "itálico"
  entrelinha: string; // fator (ex.: "1.5")
  tracking: string;   // em (ex.: "0.05")
  caixa: string;      // "normal" | "caixa" (caixa alta)
  /** Campos que vieram vazios e receberam o padrão — default, não
   *  decisão tipográfica (o 1.4/0 uniforme do V13 era isso). */
  faltando?: string[];
}

/** Interpreta o spec serializado — tolera variações (italic/itálico,
 *  caixa/alta, campos faltando). Retorna null se não tiver cara de spec. */
export function parseSysSpec(v: unknown): SysSpec | null {
  if (typeof v !== "string") return null;
  const parts = v.split("/").map((s) => s.trim());
  if (parts.length < 4 || !parts[0]) return null;
  // Entrelinha é FATOR (1.4), não porcentagem nem px: o modelo emite
  // "150" (150%) ou "18" (px) às vezes — sem a guarda vira line-height
  // de ~200px no specimen (o bug do preview gigante do Brand Kit).
  const leading = (s: string | undefined): string => {
    let n = parseFloat(s ?? "");
    if (!Number.isFinite(n)) return "1.4";
    if (n >= 50) n /= 100;                 // "150" = 150%
    else if (n > 2.5) n /= 16;             // "30"/"18" = px em corpo ~16px
    return String(Math.min(Math.max(n, 0.9), 2.5).toFixed(2)).replace(/0+$/, "").replace(/\.$/, "");
  };
  // Tracking é em: |v|>1 é px/arbitrário → escala p/ em e clampa.
  const track = (s: string | undefined): string => {
    let n = parseFloat(s ?? "");
    if (!Number.isFinite(n)) return "0";
    if (Math.abs(n) > 1) n /= 100;
    return String(Math.min(Math.max(n, -0.1), 0.3).toFixed(3)).replace(/0+$/, "").replace(/\.$/, "");
  };
  const estilo = /it[aá]lico?/i.test(parts[2] ?? "") ? "itálico" : "normal";
  const caixa = /caixa|alta|upper/i.test(parts[5] ?? parts[parts.length - 1] ?? "") ? "caixa" : "normal";
  const faltando: string[] = [];
  if (!/^\d{3}$/.test(parts[1] ?? "")) faltando.push("peso");
  if (!(parts[3] && /^-?\d+(\.\d+)?$/.test(parts[3]))) faltando.push("entrelinha");
  if (!(parts[4] && /^-?\d+(\.\d+)?$/.test(parts[4]))) faltando.push("tracking");
  return {
    familia: parts[0],
    peso: /^\d{3}$/.test(parts[1] ?? "") ? parts[1] : "400",
    estilo,
    entrelinha: leading(parts[3] && /^-?\d+(\.\d+)?$/.test(parts[3]) ? parts[3] : undefined),
    tracking: track(parts[4] && /^-?\d+(\.\d+)?$/.test(parts[4]) ? parts[4] : undefined),
    caixa,
    faltando: faltando.length ? faltando : undefined,
  };
}

export function formatSysSpec(s: SysSpec): string {
  return `${s.familia}/${s.peso}/${s.estilo}/${s.entrelinha}/${s.tracking}/${s.caixa}`;
}

/* ── Contraste WCAG para os previews ───────────────────────── */

function lum(hex: string): number {
  const c = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(a: string, b: string): number {
  const la = lum(a), lb = lum(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Escolhe a cor de texto mais legível sobre `bg`: prefere a cor da
 *  PALETA com melhor contraste quando ela passa de 4.5:1 (WCAG AA);
 *  caso contrário cai no neutro adequado ao fundo — nunca devolve
 *  combinação ilegível. */
export function bestInk(bg: string, candidates: string[]): string {
  if (!HEX.test(bg)) return "#1b1b1f";
  let bestPal = "", bestR = 0;
  for (const c of candidates) {
    if (typeof c !== "string" || !HEX.test(c)) continue;
    const r = contrastRatio(bg, c);
    if (r > bestR) { bestR = r; bestPal = c; }
  }
  if (bestR >= 4.5) return bestPal;
  return lum(bg) > 0.35 ? "#1b1b1f" : "#f6f4ef";
}

/** Igual ao bestInk, mas para o acento (título/CTA): exige ≥2.5:1 e
 *  aceita o melhor disponível mesmo abaixo disso (aviso separado). */
export function bestAccent(bg: string, candidates: string[]): string {
  const pool = candidates.filter((c) => typeof c === "string" && HEX.test(c));
  if (!pool.length) return bestInk(bg, []);
  let best = pool[0], bestR = 0;
  for (const c of pool) {
    const r = contrastRatio(bg, c);
    if (r > bestR) { bestR = r; best = c; }
  }
  return best;
}

/* ── Textos demonstrativos por nicho ─────────────────────────
 * Frases no ESTILO do segmento — sem ofertas, preços ou dados
 * comerciais inventados. Fallback neutro quando o nicho não casa. */

interface DemoSet { display: string; sub: string; corpo: string; micro: string; cta: string }

const DEMO_GENERICO: DemoSet = {
  display: "Uma identidade que se reconhece de longe.",
  sub: "Identidade desenhada para durar.",
  corpo: "Texto complementar da marca, com ritmo e leitura confortável em qualquer formato.",
  micro: "Microtipografia · informações de apoio",
  cta: "Saiba mais",
};

const DEMO_NICHOS: { chave: RegExp; demo: DemoSet }[] = [
  {
    chave: /restaurante|gastr|quiosque|praia|bar\b|frutos do mar|card[aá]pio|bistr[oô]|lanchonete|caf[ée]/i,
    demo: {
      display: "O mar chama. A mesa responde.",
      sub: "Sabores que contam a história da casa.",
      corpo: "Uma experiência pensada para ser saboreada sem pressa, do primeiro olhar ao último gole.",
      micro: "cardápio · ambiente · experiência",
      cta: "Conheça a casa",
    },
  },
  {
    chave: /est[ée]tica|beleza|sal[aã]o|barbearia|spa|manicure|sobrancelha|cabelo/i,
    demo: {
      display: "Beleza que veste bem você.",
      sub: "Cuidado que se vê no detalhe.",
      corpo: "Um atendimento pensado para realçar o que você já tem de melhor.",
      micro: "cuidado · estilo · bem-estar",
      cta: "Conheça o espaço",
    },
  },
  {
    chave: /academia|fitness|crossfit|personal|treino|pilates|yoga|luta/i,
    demo: {
      display: "Seu corpo agradece a constância.",
      sub: "Treino com propósito, não com pressa.",
      corpo: "Evolução construída dia após dia, com técnica e acompanhamento de verdade.",
      micro: "treino · disciplina · evolução",
      cta: "Comece hoje",
    },
  },
  {
    chave: /moda|roupa|vestu[aá]rio|boutique|loja de roupa|atacado|varejo fashion/i,
    demo: {
      display: "Estilo que não precisa gritar.",
      sub: "Peças escolhidas para durar além da estação.",
      corpo: "Curadoria pensada para quem veste personalidade, não apenas tendência.",
      micro: "coleção · curadoria · estilo",
      cta: "Veja a coleção",
    },
  },
  {
    chave: /tecnologia|software|app|sistema|saas|digital|dados|ia\b/i,
    demo: {
      display: "Tecnologia que resolve de verdade.",
      sub: "Simples por fora, poderoso por dentro.",
      corpo: "Construído para funcionar todos os dias, sem complicar a sua rotina.",
      micro: "produto · tecnologia · suporte",
      cta: "Conheça a solução",
    },
  },
  {
    chave: /advogad|consultoria|contabil|juridic|escrit[óo]rio|imobili[aá]ria|corretor|seguros|finan/i,
    demo: {
      display: "Confiança se constrói com clareza.",
      sub: "Experiência que traduz o complexo.",
      corpo: "Cada caso tratado com a atenção que ele merece, do início ao fim.",
      micro: "experiência · ética · resultado",
      cta: "Fale conosco",
    },
  },
  {
    chave: /cl[íi]nica|sa[úu]de|m[ée]dic|dentist|psic[óo]logo|fisioterap|nutri/i,
    demo: {
      display: "Cuidar bem é o nosso trabalho.",
      sub: "Saúde tratada com atenção e método.",
      corpo: "Acompanhamento próximo, escuta atenta e cuidado em cada etapa.",
      micro: "cuidado · saúde · confiança",
      cta: "Agende uma visita",
    },
  },
  {
    chave: /escola|curso|educa[çc][aã]o|aula|idioma|ensino/i,
    demo: {
      display: "Aprender muda a rota.",
      sub: "Ensino que respeita o seu ritmo.",
      corpo: "Método, prática e acompanhamento para transformar esforço em resultado.",
      micro: "ensino · método · evolução",
      cta: "Conheça o curso",
    },
  },
];

export function demoTexts(contexto: string): DemoSet {
  for (const n of DEMO_NICHOS) if (n.chave.test(contexto)) return n.demo;
  return DEMO_GENERICO;
}
