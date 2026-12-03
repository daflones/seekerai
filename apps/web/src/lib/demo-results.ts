/** Keep a result's identity independent of filtering, sorting and pagination. */
export function selectDemoResults<T extends { nome: string | null; bairro: string | null }>(
  leads: readonly T[], saved: readonly string[], savedOnly: boolean, reverse: boolean,
) {
  const filtered = leads.map((lead, index) => ({ lead, index, key: `${lead.nome ?? index}-${lead.bairro ?? ""}-${index}` }))
    .filter(item => !savedOnly || saved.includes(item.key));
  return reverse ? [...filtered].reverse() : filtered;
}
