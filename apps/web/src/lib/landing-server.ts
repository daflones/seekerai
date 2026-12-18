import "server-only";
import { unstable_cache } from "next/cache";
import { ART_NATY_SLUG, DONA_FULO_SLUG } from "@/lib/landing-feature-preview";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parseLandingContent, parseNicheSlugs } from "@/lib/landing-content";
import { parseLandingOverrides } from "@/lib/landing-overrides";

// Índices casam com a ordem de `sites.niches` nas mensagens da landing
// (0 barbearias · 1 clínicas · 2 restaurantes · 3 tatuagem). O nicho real
// mora em leads.categoria (categoria vinda da busca) — sites.tipo é só o
// tema visual (barbearia|beleza), por isso o join é necessário.
const NICHE_MATCH: [number, RegExp][] = [
  [0, /barbearia|barber/i],
  [1, /cl[ií]nica|clinic|est[ée]tica|sal[aã]o|beleza|spa|dent|fisio/i],
  [2, /restaurante|restaurant|pizzaria|lanchonete|cafeteria|padaria|hamburgueria|churrascaria|sushi|food/i],
  [3, /tatuagem|tattoo|piercing/i],
];

export type NicheSite = { slug: string; name: string } | null;

// Rótulo de nicho de um site sem lead vinculado (demos): usa o schema do
// vocab ("BarberShop", "Restaurant") + nome — mesma regex dos nichos.
const siteNicheText = (row: { nome?: string | null; vocab?: { schema?: string; rotulo?: string } | null }) =>
  `${row.vocab?.schema ?? ""} ${row.vocab?.rotulo ?? ""} ${row.nome ?? ""}`;

type LandingLang = "pt" | "en" | "es" | "fr" | "de" | "it";

/** Tag do cache da landing — rotas do admin que mudam a landing chamam revalidateTag(LANDING_CACHE_TAG). */
export const LANDING_CACHE_TAG = "landing";

// A landing é a página mais visitada (anúncio, robôs) e era montada do zero
// a cada visita. Cache de 5min por idioma: o admin invalida na hora ao salvar.
const cachedLandingContent = unstable_cache(
  (lang: LandingLang) => loadLandingContent(lang),
  ["landing-content-v2"],
  { revalidate: 300, tags: [LANDING_CACHE_TAG] },
);

export async function publicLandingContent(lang: LandingLang = "pt", { fresh = false } = {}) {
  return fresh ? loadLandingContent(lang) : cachedLandingContent(lang);
}

// Só os campos que a escolha de nicho/idioma usa — o `config` inteiro de
// 120 sites (textos, galerias, vídeos) pesava MBs por visita.
const SITE_LITE = "slug,nome,lang:config->>lang,vocab:config->vocab";

async function loadLandingContent(lang: LandingLang) {
  const admin = createSupabaseAdminClient();
  // Visitante fora do BR vê só sites no idioma internacional (en); a base
  // BR mantém o comportamento atual (todos os publicados, maioria pt).
  const siteLang = lang === "pt" ? null : "en";
  const [{ data }, { data: ovRow }, { data: niRow }, { data: nicheRows }, { data: featureRows }] = await Promise.all([
    admin.from("app_settings").select("value").eq("key", "landing_content").maybeSingle(),
    admin.from("app_settings").select("value").eq("key", "landing_overrides").maybeSingle(),
    admin.from("app_settings").select("value").eq("key", "landing_niches").maybeSingle(),
    admin.from("sites").select(`${SITE_LITE},leads(categoria)`)
      .eq("publicado", true).order("created_at", { ascending: false }).limit(120),
    admin.from("sites").select("slug,nome").eq("publicado", true).in("slug", [DONA_FULO_SLUG, ART_NATY_SLUG]),
  ]);
  const featureRow = featureRows?.find(row => row.slug === DONA_FULO_SLUG);
  const featureSite: NicheSite = featureRow ? { slug: featureRow.slug, name: featureRow.nome } : null;
  const content = parseLandingContent(data?.value);
  const overrides = parseLandingOverrides(ovRow?.value);
  const langRows = (nicheRows ?? []).filter((row) => {
    const l = (row.lang as string | null) ?? "pt";
    return siteLang ? l === siteLang : l === "pt";
  });

  // Site publicado mais recente por nicho — para a seção de nichos mostrar
  // exemplos reais (com mídias e avaliações) em vez de só mockups.
  const nicheSites: NicheSite[] = NICHE_MATCH.map(() => null);
  for (const row of langRows) {
    const categoria = (row.leads as { categoria?: unknown } | null)?.categoria;
    const hay = typeof categoria === "string" && categoria ? categoria
      : siteNicheText({ nome: row.nome, vocab: row.vocab as { schema?: string; rotulo?: string } | null });
    const hit = NICHE_MATCH.find(([index, re]) => !nicheSites[index] && re.test(hay));
    if (hit) nicheSites[hit[0]] = { slug: row.slug, name: row.nome };
  }

  // Curadoria manual por nicho (admin): niche_slugs[idioma][i] sobrescreve o
  // auto-pick daquele nicho — respeitando o filtro de idioma do visitante.
  const picks = parseNicheSlugs(niRow?.value)[siteLang ? "en" : "pt"];
  if (picks?.some(Boolean)) {
    const { data: pickRows } = await admin.from("sites").select("slug,nome,lang:config->>lang")
      .eq("publicado", true).in("slug", picks.filter(Boolean));
    const bySlug = new Map((pickRows ?? []).map((row) => [row.slug, row]));
    picks.forEach((slug, i) => {
      if (!slug || i >= NICHE_MATCH.length) return;
      const row = bySlug.get(slug);
      const l = (row?.lang as string | null | undefined) ?? "pt";
      if (row && (siteLang ? l === siteLang : l === "pt")) {
        nicheSites[i] = { slug: row.slug, name: row.nome };
      }
    });
  }

  // Site em destaque no topo (hero) — escolha manual do admin; vazio cai
  // pro automático (nicho mais recente / vitrine). Fora do BR, um hero
  // em PT só entra se o modelo tiver tradução própria para a landing.
  let heroSite: NicheSite = null;
  // Replace the legacy showcase pick, while respecting later admin choices.
  const art = featureRows?.find(row => row.slug === ART_NATY_SLUG);
  const useStudio = !content.hero_slug || content.hero_slug === ART_NATY_SLUG ||
    content.hero_slug === "savatore-burger-itaim-paulista-sao-paulo";
  if (art && useStudio) {
    heroSite = { slug: art.slug, name: art.nome };
  } else if (content.hero_slug) {
    const { data: hero } = await admin.from("sites").select("slug,nome,lang:config->>lang")
      .eq("slug", content.hero_slug).eq("publicado", true).maybeSingle();
    if (hero && (!siteLang || hero.slug === ART_NATY_SLUG || hero.lang === siteLang)) {
      heroSite = { slug: hero.slug, name: hero.nome };
    }
  }
  if (!heroSite && siteLang) heroSite = langRows[0] ? { slug: langRows[0].slug, name: langRows[0].nome } : null;

  // Sem curadoria manual, a vitrine cai para os sites publicados mais
  // recentes — já são públicos em /site/<slug>, então mostrar na landing
  // não expõe nada novo.
  // A curadoria manual é da vitrine BR — fora dele, os demos localizados.
  if (!content.showcase_slugs.length || siteLang) {
    return { content, overrides, featureSite, heroSite, sites: langRows.slice(0, 8).map((row) => ({ slug: row.slug, name: row.nome })), nicheSites };
  }
  const { data: rows } = await admin.from("sites").select("slug,nome")
    .eq("publicado", true).in("slug", content.showcase_slugs);
  const bySlug = new Map((rows ?? []).map((row) => [row.slug, { slug: row.slug, name: row.nome }]));
  return { content, overrides, featureSite, nicheSites, heroSite, sites: content.showcase_slugs.flatMap((slug) => {
    const site = bySlug.get(slug);
    return site ? [site] : [];
  }) };
}
