export const choices = {
  idade: ["14-17", "18-24", "25-34", "35-44", "45-54", "55+"],
  dor: ["encontrar_clientes", "criar_sites", "posts_redes", "fechar_vendas", "tempo", "comecar"],
  ajuda: ["achar_leads", "sites_apps", "posts", "mensagens", "copiloto", "tudo"],
  objetivo: ["renda_extra", "primeiro_cliente", "agencia", "escalar"],
} as const;

export function radarDestination(autoSearch: boolean, plan?: string | null) {
  const query = new URLSearchParams();
  if (autoSearch) query.set("primeira", "1");
  if (plan) query.set("plano", plan);
  return `/app/buscar${query.size ? `?${query}` : ""}`;
}
