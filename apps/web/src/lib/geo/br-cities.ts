// Municípios do Brasil (IBGE, 5.570 cidades com coordenadas) para o
// autocompletar da busca e para o globo/mapa saberem onde fica a cidade.
// O JSON (~230 KB, ~75 KB gzip) só é baixado quando a tela de busca abre.

export interface BrCity {
  nome: string;
  uf: string;
  lat: number;
  lng: number;
  capital: boolean;
  /** "Cabo Frio, RJ" — mesmo formato do catálogo de cidades da busca. */
  label: string;
  /** Nome sem acento, minúsculo, para comparar o que a pessoa digita. */
  key: string;
}

export const UF_NAMES: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão",
  MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará",
  PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export function normText(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

let cache: Promise<BrCity[]> | null = null;

export function loadBrCities(): Promise<BrCity[]> {
  cache ??= import("./municipios-br.json").then((m) => {
    const rows = (m.default ?? m) as unknown as [string, string, number, number, number][];
    return rows.map(([nome, uf, lat, lng, cap]) => ({
      nome, uf, lat, lng, capital: cap === 1, label: `${nome}, ${uf}`, key: normText(nome),
    }));
  }).catch((err: unknown) => { cache = null; throw err; });
  return cache!;
}

/** "Cabo Frio, RJ" / "cabo frio rj" / "Cabo Frio" → cidade, se existir. */
export function findCity(list: BrCity[], text: string): BrCity | null {
  const { name, uf } = splitUf(text);
  if (!name) return null;
  const hits = list.filter((c) => c.key === name && (!uf || c.uf === uf));
  if (!hits.length) return null;
  return hits.find((c) => c.capital) ?? hits[0];
}

function splitUf(text: string): { name: string; uf: string | null } {
  const raw = text.trim();
  const m = /^(.*?)[\s,/-]+([A-Za-z]{2})$/.exec(raw);
  if (m && UF_NAMES[m[2].toUpperCase()]) {
    return { name: normText(m[1]), uf: m[2].toUpperCase() };
  }
  return { name: normText(raw), uf: null };
}

/** Sugestões do autocompletar: começa com > palavra começa com > contém. Capitais primeiro no empate. */
export function searchCities(list: BrCity[], text: string, limit = 7): BrCity[] {
  const { name, uf } = splitUf(text);
  if (name.length < 2) return [];
  const scored: { c: BrCity; s: number }[] = [];
  for (const c of list) {
    if (uf && c.uf !== uf) continue;
    let s = -1;
    if (c.key === name) s = 0;
    else if (c.key.startsWith(name)) s = 1;
    else if (c.key.includes(` ${name}`)) s = 2;
    else if (name.length >= 3 && c.key.includes(name)) s = 3;
    if (s < 0) continue;
    scored.push({ c, s: s * 10 + (c.capital ? 0 : 1) });
  }
  scored.sort((a, b) => a.s - b.s || a.c.nome.length - b.c.nome.length || a.c.nome.localeCompare(b.c.nome));
  return scored.slice(0, limit).map((x) => x.c);
}
