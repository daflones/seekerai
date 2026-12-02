// Normalização + digest da inteligência cromática do Brand Kit —
// client-safe (a UI deriva os mesmos campos ao trocar de proposta).
//
// Espelha typography-kit.ts: `cores.propostas[]` são as direções
// cromáticas do kit; campos legados (primaria/secundaria/destaque/
// fundo_claro/fundo_escuro/texto/auxiliares/combinacoes) são derivados
// da proposta vigente (selecionada > recomendada > 0).

const HEX = /^#?[0-9a-f]{6}$/i;
export const normHex = (v: unknown): string => {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!HEX.test(s)) return "";
  return s.startsWith("#") ? s : `#${s}`;
};

// ── OKLab (perceptual) — distância euclidiana para redundância real ──
function hexToOklab(hex: string): [number, number, number] {
  const h = normHex(hex).slice(1);
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const [r, g, b] = rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

/** Distância perceptual OKLab entre dois HEX (0 = idênticos).
 *  ~0.04 ≈ diferença apenas perceptível; <0.05 ≈ redundantes. */
export function colorDistance(a: string, b: string): number {
  const A = hexToOklab(a), B = hexToOklab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

const PAPEL_KEYS = ["primaria", "secundaria", "destaque", "fundo_claro",
  "fundo_escuro", "texto", "complementar"] as const;

interface CoresProposta {
  nome?: string; personalidade?: string; harmonia?: string;
  cores?: Record<string, unknown>;
  auxiliares?: unknown; combinacoes?: unknown;
  justificativa?: string; avaliacao?: unknown; origem?: unknown;
}

const recObj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};

/** Extrai o mapa papel→HEX de uma proposta (cores:{papel:hex} ou
 *  cores:[{cor:hex,papel}...] — ambos os formatos do schema). */
export function proposalPalette(p: CoresProposta): Record<string, string> {
  const src = recObj(p.cores);
  const out: Record<string, string> = {};
  for (const k of PAPEL_KEYS) {
    const h = normHex(src[k]);
    if (h) out[k] = h;
  }
  if (Array.isArray(p.cores)) {
    for (const c of p.cores) {
      const o = recObj(c);
      const papel = String(o.papel ?? "").toLowerCase().replace(/\s+/g, "_");
      const h = normHex(o.cor ?? o.hex);
      if (h && papel && !out[papel]) out[papel] = h;
    }
  }
  return out;
}

/** Garante `selecionada` em cores.propostas e deriva os campos legados
 *  (primaria…texto, auxiliares, combinacoes) da proposta vigente.
 *  Idempotente; kits sem propostas passam intactos. */
export function normalizeKitCores(
  cores: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...cores };
  const props = Array.isArray(out.propostas)
    ? (out.propostas as CoresProposta[]).filter((p) => p && typeof p === "object")
    : [];
  if (!props.length) return out;
  const sel = Number(out.selecionada), rec = Number(out.recomendada);
  const idx = Number.isInteger(sel) && sel >= 0 && sel < props.length ? sel
    : Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
  out.selecionada = idx;
  out.recomendada = Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
  const p = props[idx];
  const pal = proposalPalette(p);
  for (const k of PAPEL_KEYS) if (pal[k]) out[k] = pal[k];
  if (Array.isArray(p.auxiliares)) {
    out.auxiliares = (p.auxiliares as unknown[]).map(normHex).filter(Boolean);
  }
  if (Array.isArray(p.combinacoes)) out.combinacoes_prop = p.combinacoes;
  if (typeof p.personalidade === "string") out.personalidade_cromatica = p.personalidade;
  if (typeof p.harmonia === "string") out.harmonia = p.harmonia;
  const hist = Array.isArray(out.historico) ? out.historico as unknown[] : [];
  out.historico = hist;
  return out;
}

/** Digest cromático p/ o diretor de arte (~1k chars): paleta vigente
 *  com funções, personalidade, harmonia, combinacoes autorizadas e
 *  regras — não um JSON de HEX solto. */
export function colorDigestForAD(kit: Record<string, unknown> | null | undefined): string {
  const cores = recObj(kit?.cores);
  const props = Array.isArray(cores.propostas)
    ? (cores.propostas as CoresProposta[]).filter((p) => p && typeof p === "object") : [];
  const sel = Number(cores.selecionada), rec = Number(cores.recomendada);
  const idx = Number.isInteger(sel) && sel >= 0 && sel < props.length ? sel
    : Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
  const vig = props[idx];
  const pal = vig ? proposalPalette(vig) : Object.fromEntries(
    PAPEL_KEYS.map((k) => [k, normHex(cores[k])]).filter(([, v]) => v)) as Record<string, string>;
  const nomes = recObj(cores.nomes);
  const ident = Array.isArray(cores.cores_identificadas ?? kit?.cores_identificadas)
    ? (cores.cores_identificadas ?? kit?.cores_identificadas) as unknown[] : [];
  if (!Object.keys(pal).length) return "";
  const combos = Array.isArray(cores.combinacoes_prop) ? cores.combinacoes_prop
    : Array.isArray(vig?.combinacoes) ? vig.combinacoes
    : Array.isArray(kit?.combinacoes) ? kit!.combinacoes : [];
  const comboTxt = (combos as Record<string, unknown>[]).slice(0, 4).map((c) => {
    const o = recObj(c);
    return `${o.contexto ?? "uso"}: fundo ${o.fundo ?? "?"}/tit ${o.titulos ?? "?"}/txt ${o.textos ?? "?"}${o.destaque ? `/ac ${o.destaque}` : ""}${o.quando ? ` (${String(o.quando).slice(0, 60)})` : ""}`;
  }).join("; ");
  return [
    "IDENTIDADE CROMÁTICA APROVADA (obrigatória — só cores da paleta):",
    Object.entries(pal).map(([k, h]) => {
      const nm = typeof nomes[h] === "string" ? ` "${nomes[h]}"` : "";
      const oficial = ident.some((c) => {
        const o = recObj(c);
        return normHex(o.cor ?? o.hex) === h && (o.obrigatoria === true || o.oficial === true);
      }) ? " [OFICIAL — não alterar]" : "";
      return `${k} ${h}${nm}${oficial}`;
    }).join("; "),
    Array.isArray(cores.auxiliares) && (cores.auxiliares as unknown[]).length
      ? `auxiliares: ${(cores.auxiliares as unknown[]).map(normHex).filter(Boolean).join(", ")}` : "",
    vig?.personalidade || cores.personalidade_cromatica
      ? `personalidade cromática: ${String(vig?.personalidade ?? cores.personalidade_cromatica).slice(0, 140)}` : "",
    vig?.harmonia || cores.harmonia ? `harmonia: ${String(vig?.harmonia ?? cores.harmonia).slice(0, 100)}` : "",
    comboTxt ? `combinações autorizadas: ${comboTxt}` : "",
    "REGRAS: use SÓ cores desta paleta (fotografias reais mantêm suas",
    "cores — não tonalize o produto/ambiente); a combinação é decisão",
    "por peça, não a mesma sempre; títulos não levam automaticamente a",
    "cor mais vibrante; destaque é escasso e intencional; textos ≥4.5:1,",
    "títulos ≥3:1; contraste se resolve com cor/posição/plano gráfico —",
    "nunca com sombra pesada nem filtro sobre a foto.",
  ].filter(Boolean).join("\n");
}

/** Reparo determinístico (§13): normaliza HEX, remove redundantes
 *  perceptuais (<0.05 OKLab) e referências fora da paleta nas combos.
 *  Retorna {cores, fixes} — fixes registrados, nunca silenciosos. */
export function repairKitCores(cores: Record<string, unknown>): {
  cores: Record<string, unknown>; fixes: string[];
} {
  const out = { ...cores };
  const fixes: string[] = [];
  const seen = new Map<string, string>();
  const aux: string[] = [];
  for (const v of (Array.isArray(out.auxiliares) ? out.auxiliares : []) as unknown[]) {
    const h = normHex(v);
    if (!h) { fixes.push(`auxiliar inválido removido: ${String(v).slice(0, 20)}`); continue; }
    if ([...seen.values()].some((o) => colorDistance(h, o) < 0.05)) {
      fixes.push(`auxiliar redundante removido: ${h}`);
      continue;
    }
    seen.set(h, h); aux.push(h);
  }
  out.auxiliares = aux;
  return { cores: out, fixes };
}
