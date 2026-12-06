// Controle de orçamento do Logo Lab (§9) — teto por recuperação completa
// de UMA marca (master + variantes derivadas sem custo extra). Funções
// puras para permitir teste sem chamadas pagas.

export const DEFAULT_LAB_BUDGET_USD = 0.15;

/** Fator de qualidade sobre a estimativa base observada (medium≈1).
 * "high" nos gpt-image custa ~30% a mais; "low" ~40% a menos. */
export function estimateRunCost(custoBase: number, quality?: string | null): number {
  const f = quality === "high" ? 1.3 : quality === "low" ? 0.6 : 1;
  return Math.round(custoBase * f * 1000) / 1000;
}

/** Bloqueia a execução ANTES da chamada paga quando a estimativa máxima
 * calculável já estoura o orçamento (§9: sem retries/refinamentos pagos
 * automáticos; a estimativa é teto calculável, não garantia de cobrança). */
export function budgetExceeded(estimativaUsd: number, orcamentoUsd: number): boolean {
  return estimativaUsd > orcamentoUsd + 1e-9;
}
