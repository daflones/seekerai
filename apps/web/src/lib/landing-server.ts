import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parseLandingContent } from "@/lib/landing-content";
import { parseLandingOverrides } from "@/lib/landing-overrides";

// Índices casam com a ordem de `sites.niches` nas mensagens da landing
// (0 barbearias · 1 clínicas · 2 restaurantes · 3 mercados). O nicho real
// mora em leads.categoria (categoria vinda da busca) — sites.tipo é só o
// tema visual (barbearia|beleza), por isso o join é necessário.
const NICHE_MATCH: [number, RegExp][] = [
  [0, /barbearia|barber/i],
  [1, /cl[ií]nica|clinic|est[ée]tica|sal[aã]o|beleza|spa|dent|fisio/i],
  [2, /restaurante|restaurant|pizzaria|lanchonete|cafeteria|padaria|hamburgueria|churrascaria|sushi|food/i],
  [3, /mercado|market|supermerc|mercearia|hortifr|a[cç]ougue|conveni|emp[óo]rio/i],
];

export type NicheSite = { slug: string; name: string } | null;

export async function publicLandingContent() {
  const admin = createSupabaseAdminClient();
  const [{ data }, { data: ovRow }, { data: nicheRows }] = await Promise.all([
    admin.from("app_settings").select("value").eq("key", "landing_content").maybeSingle(),
    admin.from("app_settings").select("value").eq("key", "landing_overrides").maybeSingle(),
    admin.from("sites").select("slug,nome,leads(categoria)")
      .eq("publicado", true).order("created_at", { ascending: false }).limit(120),
  ]);
  const content = parseLandingContent(data?.value);
  const overrides = parseLandingOverrides(ovRow?.value);

  // Site publicado mais recente por nicho — para a seção de nichos mostrar
  // exemplos reais (com mídias e avaliações) em vez de só mockups.
  const nicheSites: NicheSite[] = NICHE_MATCH.map(() => null);
  for (const row of nicheRows ?? []) {
    const categoria = (row.leads as { categoria?: unknown } | null)?.categoria;
    if (typeof categoria !== "string" || !categoria) continue;
    const hit = NICHE_MATCH.find(([index, re]) => !nicheSites[index] && re.test(categoria));
    if (hit) nicheSites[hit[0]] = { slug: row.slug, name: row.nome };
  }

  // Site em destaque no topo (hero) — escolha manual do admin; vazio cai
  // pro automático (nicho mais recente / vitrine).
  let heroSite: NicheSite = null;
  if (content.hero_slug) {
    const { data: hero } = await admin.from("sites").select("slug,nome")
      .eq("slug", content.hero_slug).eq("publicado", true).maybeSingle();
    if (hero) heroSite = { slug: hero.slug, name: hero.nome };
  }

  // Sem curadoria manual, a vitrine cai para os sites publicados mais
  // recentes — já são públicos em /site/<slug>, então mostrar na landing
  // não expõe nada novo.
  if (!content.showcase_slugs.length) {
    const { data: latest } = await admin.from("sites").select("slug,nome")
      .eq("publicado", true).order("created_at", { ascending: false }).limit(8);
    return { content, overrides, heroSite, sites: (latest ?? []).map((row) => ({ slug: row.slug, name: row.nome })), nicheSites };
  }
  const { data: rows } = await admin.from("sites").select("slug,nome")
    .eq("publicado", true).in("slug", content.showcase_slugs);
  const bySlug = new Map((rows ?? []).map((row) => [row.slug, { slug: row.slug, name: row.nome }]));
  return { content, overrides, nicheSites, heroSite, sites: content.showcase_slugs.flatMap((slug) => {
    const site = bySlug.get(slug);
    return site ? [site] : [];
  }) };
}
