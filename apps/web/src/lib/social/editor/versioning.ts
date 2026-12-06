import "server-only";

// Versionamento compartilhado das rotas do editor — mesma convenção
// do runRefinePost/PUT: meta.versoes (máx. 10, v0 = original) +
// meta.edicoes (máx. 20, rastreabilidade: instrução/modelo/custo).
export interface VersionEntry {
  imagens: string[];
  spec: unknown;
  origem: string;
  criado_em: string | null;
  modelo?: string | null;
  instrucao?: string | null;
}

/** Empilha uma versão restaurável; v0 = estado original na primeira
 * edição registrada. Imagens anteriores nunca são sobrescritas. */
export function pushVersion(
  meta: Record<string, unknown>,
  prevState: { imagens: string[]; spec: unknown; criado_em?: string | null },
  next: { imagens: string[]; spec: unknown; origem: string; modelo?: string | null; instrucao?: string | null },
): VersionEntry[] {
  const prev = Array.isArray(meta.versoes) ? meta.versoes as VersionEntry[] : [];
  const v0: VersionEntry = { imagens: prevState.imagens, spec: prevState.spec, origem: "original", criado_em: prevState.criado_em ?? null };
  const all = [...(prev.length ? prev : [v0]), {
    imagens: next.imagens, spec: next.spec, origem: next.origem,
    criado_em: new Date().toISOString(),
    modelo: next.modelo ?? null, instrucao: next.instrucao ?? null,
  }];
  // O original (v0) NUNCA sai do histórico — o limite de 10 protege
  // só as versões recentes (§35).
  return all.length > 10 ? [all[0], ...all.slice(-9)] : all;
}

export function pushEdit(
  meta: Record<string, unknown>,
  rec: Record<string, unknown>,
): Record<string, unknown>[] {
  const prev = Array.isArray(meta.edicoes) ? meta.edicoes as Record<string, unknown>[] : [];
  return [...prev, { ...rec, criado_em: new Date().toISOString(), erro: null }].slice(-20);
}
