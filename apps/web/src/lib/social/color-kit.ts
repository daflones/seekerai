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

/** OKLCH de um HEX: [L(0-1), C(~0-0.4), h(0-360)] — luminosidade
 *  perceptual, croma e matiz para curadoria/validação. */
export function oklch(hex: string): [number, number, number] {
  const [L, a, b] = hexToOklab(hex);
  let h = Math.atan2(b, a) * 180 / Math.PI;
  if (h < 0) h += 360;
  return [L, Math.hypot(a, b), h];
}

/** Achados perceptuais de uma paleta papel→HEX — hierarquia, profundidade,
 *  competição cromática, neutros falsos. Complemento da curadoria, não
 *  fórmula de beleza. */
export function perceptualIssues(pal: Record<string, string>): string[] {
  const out: string[] = [];
  const entries = Object.entries(pal).filter(([, h]) => HEX.test(h));
  const lab = entries.map(([k, h]) => ({ k, h, o: oklch(h) }));
  // Profundidade: amplitude de luminosidade entre claro e escuro.
  const ls = lab.map((x) => x.o[0]);
  if (ls.length >= 3 && Math.max(...ls) - Math.min(...ls) < 0.4) {
    out.push("pouca profundidade — cores na mesma faixa de luminosidade");
  }
  // Competição cromática: cores saturadas na MESMA faixa de luminosidade
  // gritam com o mesmo peso — protagonismo dividido (a falha do V13:
  // teal+laranja+verde todos em L≈0.65). Par com matiz próximo compete
  // já a dois; matizes distintos competem a partir de três.
  const loud = lab.filter((x) => x.o[1] > 0.1 && x.o[0] > 0.3 && x.o[0] < 0.8);
  const band = loud.filter((x) =>
    loud.filter((y) => Math.abs(y.o[0] - x.o[0]) < 0.15).length >= 3);
  if (band.length >= 3) {
    out.push(`${band.map((x) => x.h).join(" × ")} competem — ${band.length} cores saturadas na mesma faixa de luminosidade`);
  } else {
    for (let i = 0; i < loud.length; i++) {
      for (let j = i + 1; j < loud.length; j++) {
        const dl = Math.abs(loud[i].o[0] - loud[j].o[0]);
        const dh = Math.min(Math.abs(loud[i].o[2] - loud[j].o[2]),
          360 - Math.abs(loud[i].o[2] - loud[j].o[2]));
        if (dl < 0.1 && dh < 60) {
          out.push(`${loud[i].h} × ${loud[j].h} competem — saturadas, mesma luminosidade e matiz próximo`);
        }
      }
    }
  }
  // Neutro falso: fundo ou papel de sustentação com croma alto.
  for (const k of ["fundo_claro", "fundo_escuro"] as const) {
    const f = lab.find((x) => x.k === k);
    if (f && f.o[1] > 0.16) {
      out.push(`${k} ${f.h} cromático demais p/ papel de sustentação (croma ${f.o[1].toFixed(2)})`);
    }
  }
  // Texto cromático sem necessidade: texto precisa ler, não colorir.
  const tx = lab.find((x) => x.k === "texto");
  if (tx && tx.o[1] > 0.12) {
    out.push(`texto ${tx.h} cromático — texto pede neutro profundo, não acento`);
  }
  return out;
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
/** Score determinístico para a recomendação automática — fidelidade,
 *  hierarquia e profundidade medidas na PALETA CONSTRUÍDA. Não conta
 *  quantidade de cores, não usa a autoavaliação do modelo nem
 *  proximidade cega de matiz. */
export function proposalScore(p: Record<string, unknown>): number {
  const pal = proposalPalette(p as never);
  const hDist = (a: string, b: string) => {
    const d = Math.abs(oklch(a)[2] - oklch(b)[2]);
    return Math.min(d, 360 - d);
  };
  const chromatic = [pal.primaria, pal.secundaria, pal.destaque]
    .filter((h): h is string => !!h && oklch(h)[1] > 0.03);
  const spread = chromatic.length > 1
    ? Math.max(...chromatic.map((x, i) => Math.max(...chromatic.slice(i + 1).map((y) => hDist(x, y)))))
    : 0;
  let s = 0;
  // Destaque com eixo próprio (função real) — não variação da família.
  if (pal.destaque && pal.primaria && hDist(pal.destaque, pal.primaria) >= 60) s += 2;
  // Profundidade: fundo escuro escuro de fato e claro claro de fato.
  if (pal.fundo_escuro && relLum(pal.fundo_escuro) < 0.1
    && pal.fundo_claro && relLum(pal.fundo_claro) > 0.6) s += 1;
  // Hierarquia de luminosidade entre os dois protagonistas.
  if (pal.secundaria && pal.primaria
    && Math.abs(relLum(pal.secundaria) - relLum(pal.primaria)) > 0.15) s += 1;
  // Monocromia declarada é decisão artística; monocromia acidental
  // (3+ cromáticas num bando de <90°) é falta de direção.
  const mono = String(p.estrategia ?? "").includes("mono");
  if (mono) s += 1;
  else if (chromatic.length >= 3 && spread < 90) s -= 2;
  return s;
}

export function normalizeKitCores(
  cores: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...cores };
  const props = Array.isArray(out.propostas)
    ? (out.propostas as CoresProposta[]).filter((p) => p && typeof p === "object")
    : [];
  if (!props.length) return out;
  const sel = Number(out.selecionada), rec = Number(out.recomendada);
  // Propostas marcadas `invalida` pelo reparo nunca vigem — a vigente
  // é a selecionada válida > recomendada válida > primeira válida.
  const ok = (i: number) => Number.isInteger(i) && i >= 0 && i < props.length
    && !(props[i] as Record<string, unknown>).invalida;
  const firstOk = props.findIndex((p) => !(p as Record<string, unknown>).invalida);
  const idx = ok(sel) ? sel : ok(rec) ? rec : Math.max(firstOk, 0);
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
    // Só inclui a combinação se tiver hexes reais — "?" no digest
    // confunde o diretor de arte (bug observado na auditoria v3).
    const fundo = normHex(o.fundo), tit = normHex(o.titulos), txt = normHex(o.textos);
    if (!fundo && !tit && !txt) return "";
    return `${o.contexto ?? "uso"}: fundo ${fundo || "?"}/tit ${tit || "?"}/txt ${txt || "?"}${o.destaque ? `/ac ${o.destaque}` : ""}${o.quando ? ` (${String(o.quando).slice(0, 60)})` : ""}`;
  }).filter(Boolean).join("; ");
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

/** Luminância WCAG relativa — "fundo escuro" precisa ser escuro. */
function relLum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const wcr = (a: string, b: string) =>
  (Math.max(relLum(a), relLum(b)) + 0.05) / (Math.min(relLum(a), relLum(b)) + 0.05);

/** Reparo determinístico (§13): normaliza HEX, remove redundantes
 *  perceptuais (<0.05 OKLab) e referências fora da paleta nas combos.
 *  Por proposta: extrai HEX de auxiliares anotados ("#hex — rótulo"),
 *  remapeia combos p/ a cor mais próxima da paleta e corrige papéis
 *  semanticamente inválidos (fundo_escuro claro, texto ilegível).
 *  Proposta sem correção segura vira `invalida` — nunca vige.
 *  Retorna {cores, fixes} — fixes registrados, nunca silenciosos. */
export function repairKitCores(cores: Record<string, unknown>): {
  cores: Record<string, unknown>; fixes: string[];
} {
  const out = { ...cores };
  const fixes: string[] = [];
  const props = Array.isArray(out.propostas) ? out.propostas : [];
  for (const [pi, raw] of props.entries()) {
    const p = raw as CoresProposta & Record<string, unknown>;
    if (!p || typeof p !== "object") continue;
    const tag = `proposta ${pi}`;
    const pal = proposalPalette(p);
    const aux: string[] = [];
    for (const v of (Array.isArray(p.auxiliares) ? p.auxiliares : [])) {
      const s = typeof v === "string" ? v : "";
      const m = s.match(/#[0-9a-f]{6}/i);
      const h = m ? normHex(m[0]) : normHex(s);
      if (!h) {
        if (s.trim()) fixes.push(`${tag}: auxiliar inválido removido "${s.slice(0, 28)}"`);
        continue;
      }
      if (s.trim() && s.trim() !== m![0]) fixes.push(`${tag}: anotação removida de auxiliar → ${h}`);
      const dup = [...Object.values(pal), ...aux].some((o) => colorDistance(h, o) < 0.05);
      if (dup) continue;
      aux.push(h);
    }
    p.auxiliares = aux;
    let allowed = [...new Set([...Object.values(pal), ...aux])];
    // Papéis semânticos antes das combos — a paleta corrigida é a base.
    const setPapel = (k: string, h: string) => {
      const cs = recObj(p.cores);
      if (cs && typeof cs === "object" && !Array.isArray(p.cores)) cs[k] = h;
      pal[k] = h;
    };
    if (pal.fundo_escuro && relLum(pal.fundo_escuro) > 0.2) {
      const cand = allowed.filter((h) => h !== pal.fundo_escuro && h !== pal.texto
          && relLum(h) < 0.18)
        .sort((a, b) => relLum(a) - relLum(b))[0];
      if (cand) {
        fixes.push(`${tag}: fundo_escuro ${pal.fundo_escuro} não é escuro → ${cand}`);
        setPapel("fundo_escuro", cand);
      } else {
        p.invalida = "sem fundo escuro válido";
        fixes.push(`${tag}: inválida — fundo_escuro ${pal.fundo_escuro} claro e sem substituto`);
      }
    }
    if (pal.fundo_claro && relLum(pal.fundo_claro) < 0.6) {
      const rep = allowed.filter((h) => relLum(h) > 0.8)
        .sort((a, b) => relLum(b) - relLum(a))[0] ?? "#ffffff";
      fixes.push(`${tag}: fundo_claro ${pal.fundo_claro} não é claro → ${rep}`);
      setPapel("fundo_claro", rep);
    }
    if (pal.texto) {
      const mx = Math.max(pal.fundo_claro ? wcr(pal.texto, pal.fundo_claro) : 0,
        pal.fundo_escuro ? wcr(pal.texto, pal.fundo_escuro) : 0);
      if (mx < 3) {
        const rep = wcr("#1a1a1a", pal.fundo_claro ?? "#ffffff")
          >= wcr("#f5f5f5", pal.fundo_escuro ?? "#1a1a1a") ? "#1a1a1a" : "#f5f5f5";
        fixes.push(`${tag}: texto ${pal.texto} ilegível sobre os fundos → ${rep}`);
        setPapel("texto", rep);
      }
    }
    allowed = [...new Set([...Object.values(pal), ...aux])];
    const nearest = (h: string) => allowed
      .map((o) => [colorDistance(h, o), o] as const).sort((a, b) => a[0] - b[0])[0]?.[1];
    p.combinacoes = (Array.isArray(p.combinacoes) ? p.combinacoes : []).map((c, ci) => {
      const co = { ...recObj(c) };
      for (const k of ["fundo", "titulos", "textos", "destaque"] as const) {
        const v = co[k];
        if (v == null) continue;
        // Identificador estável: a combo pode citar o PAPEL ("primaria",
        // "fundo_escuro") em vez do HEX — resolve contra a paleta.
        const papel = typeof v === "string" ? v.trim().toLowerCase().replace(/\s+/g, "_") : "";
        const h = normHex(v) || (papel in pal ? normHex(pal[papel]) : "");
        if (!h) { fixes.push(`${tag}: combinação ${ci}.${k} hex inválido removido`); delete co[k]; continue; }
        if (!allowed.includes(h)) {
          const rep = nearest(h);
          fixes.push(`${tag}: combinação ${ci}.${k} ${h} fora da paleta → ${rep ?? "removido"}`);
          if (rep) co[k] = rep; else delete co[k];
        } else co[k] = h;
      }
      const bg = normHex(co.fundo);
      for (const k of ["titulos", "textos"] as const) {
        const h = normHex(co[k]);
        if (!bg || !h || wcr(h, bg) >= 3) continue;
        let best = h, br = wcr(h, bg);
        for (const c of [...allowed, "#1a1a1a", "#f5f5f5"]) {
          const r = wcr(c, bg);
          if (r > br) { br = r; best = c; }
        }
        fixes.push(`${tag}: combinação ${ci}.${k} ${h} → ${best} (contraste ${wcr(h, bg).toFixed(1)}:1)`);
        co[k] = best;
      }
      return co;
    });
  }
  const seen = new Map<string, string>();
  const aux: string[] = [];
  for (const v of (Array.isArray(out.auxiliares) ? out.auxiliares : []) as unknown[]) {
    const s = typeof v === "string" ? v : "";
    const m = s.match(/#[0-9a-f]{6}/i);
    const h = m ? normHex(m[0]) : normHex(v);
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
