import type { LeadRow } from "./app-client";

type Site = { slug: string; nome: string; publicado: boolean };
type Space = { id: string; lead_id: string; social_posts: { count: number }[]; brand_kits: { status: string }[]; covers?: { cover: string | null }[] };
export type Inventory = {
  sites: Site[] | null;
  posts: number | null;
  kit: "aprovado" | "rascunho" | "none" | null;
  workspace?: string;
  studioPosts: number;
  covers: string[];
  postIds: string[];
};

// Null means the query failed, never infer "no work" from a missing response.
export function leadInventory(
  ids: string[],
  outputs: Record<string, string[]> | null,
  sites: { id: string; sites: Site[] }[] | null,
  social: Space[] | null,
  postIds: Record<string, string[]> = {},
): Record<string, Inventory> {
  const spaces = new Map(social?.map(row => [row.lead_id, row]));
  const pages = new Map(sites?.map(row => [row.id, row.sites]));
  return Object.fromEntries(ids.map(id => {
    const space = spaces.get(id);
    const kits = space?.brand_kits ?? [];
    const studioPosts = outputs?.[id]?.filter(k => k === "generate_post").length ?? 0;
    const kit = !social ? null : kits.some(k => k.status === "aprovado") ? "aprovado"
      : kits.some(k => k.status === "rascunho") ? "rascunho" : "none";
    return [id, {
      sites: pages.get(id) ?? null,
      posts: outputs && social ? studioPosts + (space?.social_posts[0]?.count ?? 0) : null,
      kit, workspace: space?.id, studioPosts,
      postIds: postIds[id] ?? [],
      covers: (space?.covers ?? []).flatMap(row => row.cover?.startsWith("https://") ? [row.cover] : []),
    } satisfies Inventory];
  }));
}

export function matchesLead(lead: LeadRow, search: string) {
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const words = fold(search.trim()).split(/\s+/);
  const number = search.replace(/\D/g, "");
  if (number && !/\p{L}/u.test(search)) return !!lead.telefone?.replace(/\D/g, "").includes(number);
  const text = fold([lead.nome, lead.categoria, lead.endereco, lead.cidade, lead.bairro, lead.uf, lead.instagram, lead.telefone].join(" "));
  return words.every(word => text.includes(word));
}

export function saleAmount(input: string): number | null {
  const cleaned = input.trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(cleaned) &&
      !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const decimal = cleaned.replace(/([.,])(\d{1,2})$/, ":$2").replace(/[.,]/g, "").replace(":", ".");
  const value = Number(decimal);
  return value <= 99_999_999 ? value : null;
}
