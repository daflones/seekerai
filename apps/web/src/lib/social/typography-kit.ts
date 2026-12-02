// Normalização do bloco `fontes` do Brand Kit — client-safe (sem
// server-only) porque a UI deriva os mesmos campos ao trocar de
// proposta/editar famílias. Reexportado por brandkit-prompts.ts.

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
