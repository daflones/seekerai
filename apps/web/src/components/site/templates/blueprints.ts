/* Estruturas de página dos sites com direção de arte.

   Cada ESTRUTURA reproduz a sequência de seções de uma família de
   templates ThemeWagon (Restaurantly, Feane, Razor, Pretty, Medilab,
   Training Studio, Homeland, Minishop, Koppee…). O nicho tem 2–3
   estruturas possíveis; o slug + a versão (tema.seed) escolhem a
   estrutura e a variante de cada seção. Somado às 3–4 direções de arte
   do nicho, isso dá dezenas de combinações por nicho.

   Seção sem dado real some (ver template-site.tsx) — nada de caixa
   vazia, texto genérico ou seção de um item só. */

import { NICHE_DIRECTIONS } from "../art-direction";

export type SectionKind =
  | "topbar" | "hero" | "about" | "features" | "menu" | "offers" | "video"
  | "cta" | "booking" | "team" | "reviews" | "gallery" | "faq" | "contact" | "footer";

export interface Slot { kind: SectionKind; variants?: string[] }

export const SECTION_VARIANTS: Record<SectionKind, string[]> = {
  topbar: ["bar"],
  hero: ["direction"],
  about: ["photo-checklist", "collage-badge", "statement", "split-dark"],
  features: ["numbered", "icons", "band"],
  menu: ["dotted-tabs", "cards", "zigzag", "index"],
  offers: ["auto"],
  video: ["feature"],
  cta: ["parallax", "split-color"],
  booking: ["form"],
  team: ["cards"],
  reviews: ["slider", "cards", "big-quote"],
  gallery: ["fullbleed", "masonry", "rail"],
  faq: ["two-col", "accordion"],
  contact: ["map-split", "cards", "dark-band"],
  footer: ["columns", "centered", "giant"],
};

const s = (kind: SectionKind, ...variants: string[]): Slot => ({ kind, variants: variants.length ? variants : undefined });

/** Sequências inspiradas nos templates (refs no nome). */
/** Formatos de topo típicos de cada família de template; somados ao
    topo da direção de arte, a mesma direção ganha capas diferentes. */
export const STRUCTURE_HEROES: Record<string, string[]> = {
  restaurantly: ["bleed", "centered"], feane: ["cutout", "split"], cafe: ["editorial", "split"],
  barber: ["bleed", "split"], salon: ["centered", "editorial"], clinic: ["split", "block"],
  gym: ["bleed", "block"], estate: ["block", "split"], shop: ["collage", "split"],
};

export const STRUCTURES: Record<string, { refs: string[]; slots: Slot[] }> = {
  restaurantly: {
    refs: ["Restaurantly", "Yummy", "Restoran"],
    slots: [s("topbar"), s("hero"), s("about", "photo-checklist", "collage-badge"), s("features", "numbered"),
      s("menu", "dotted-tabs", "cards"), s("offers"), s("booking"), s("reviews", "slider", "cards"),
      s("gallery", "fullbleed", "masonry"), s("video"), s("contact", "map-split", "cards"), s("faq", "two-col"), s("footer", "columns")],
  },
  feane: {
    refs: ["Feane", "Burger", "Delfood"],
    slots: [s("hero"), s("offers"), s("menu", "cards", "dotted-tabs"), s("about", "split-dark", "collage-badge"),
      s("cta", "parallax", "split-color"), s("reviews", "cards", "slider"), s("gallery", "rail", "masonry"),
      s("contact", "cards", "map-split"), s("footer", "centered", "columns")],
  },
  cafe: {
    refs: ["Koppee", "Klassy Cafe", "Coffo"],
    slots: [s("topbar"), s("hero"), s("about", "statement", "photo-checklist"), s("menu", "dotted-tabs", "zigzag"),
      s("gallery", "fullbleed", "rail"), s("offers"), s("reviews", "slider", "big-quote"), s("cta", "parallax"),
      s("contact", "map-split", "dark-band"), s("faq", "accordion"), s("footer", "columns", "centered")],
  },
  barber: {
    refs: ["Razor", "Brber", "Barberz"],
    slots: [s("hero"), s("menu", "dotted-tabs", "index"), s("about", "collage-badge", "split-dark"), s("cta", "parallax"),
      s("team"), s("gallery", "masonry", "fullbleed"), s("reviews", "big-quote", "slider"),
      s("contact", "dark-band", "map-split"), s("faq", "two-col"), s("footer", "columns", "giant")],
  },
  salon: {
    refs: ["Pretty", "Salone", "Haircare"],
    slots: [s("hero"), s("about", "statement", "photo-checklist"), s("menu", "cards", "zigzag"), s("offers"),
      s("gallery", "rail", "masonry"), s("reviews", "big-quote", "cards"), s("booking"),
      s("contact", "cards", "map-split"), s("faq", "accordion"), s("footer", "centered", "giant")],
  },
  clinic: {
    refs: ["Medilab", "Medinova", "Dentcare"],
    slots: [s("topbar"), s("hero"), s("features", "icons", "band"), s("about", "photo-checklist", "collage-badge"),
      s("menu", "cards", "index"), s("booking"), s("team"), s("reviews", "cards", "slider"),
      s("faq", "two-col"), s("contact", "cards", "map-split"), s("footer", "columns")],
  },
  gym: {
    refs: ["Training Studio", "Gymlife", "Zacson"],
    slots: [s("hero"), s("features", "band", "icons"), s("menu", "zigzag", "cards"), s("cta", "split-color", "parallax"),
      s("about", "split-dark", "statement"), s("gallery", "fullbleed", "rail"), s("reviews", "slider", "big-quote"),
      s("contact", "dark-band", "map-split"), s("faq", "accordion"), s("footer", "giant", "columns")],
  },
  estate: {
    refs: ["Homeland", "Royal Estate", "Arkitektur"],
    slots: [s("hero"), s("menu", "cards", "zigzag"), s("about", "collage-badge", "split-dark"), s("features", "numbered", "icons"),
      s("gallery", "masonry", "fullbleed"), s("reviews", "big-quote", "cards"), s("contact", "map-split", "cards"),
      s("footer", "columns", "centered")],
  },
  shop: {
    refs: ["Minishop", "Zay Shop", "Coloshop"],
    slots: [s("hero"), s("menu", "cards", "index"), s("offers"), s("about", "statement", "split-dark"),
      s("gallery", "rail", "masonry"), s("reviews", "cards", "slider"), s("contact", "cards", "dark-band"),
      s("footer", "centered", "columns")],
  },
};

export const NICHE_STRUCTURES: Record<string, string[]> = {
  barbearia: ["barber", "salon", "gym"],
  beleza: ["salon", "clinic", "shop"],
  tattoo: ["barber", "estate", "gym"],
  trattoria: ["restaurantly", "feane", "cafe"],
  cafe: ["cafe", "restaurantly", "shop"],
  padaria: ["cafe", "feane", "shop"],
  acougue: ["feane", "restaurantly", "shop"],
  mercado: ["shop", "feane"],
  clinica: ["clinic", "salon", "estate"],
  farmacia: ["shop", "clinic"],
  otica: ["shop", "salon"],
  studio: ["gym", "clinic", "barber"],
  pet: ["clinic", "feane", "salon"],
  flora: ["shop", "salon"],
  corporativo: ["estate", "clinic"],
  varejo: ["shop", "salon", "feane"],
  hotel: ["estate", "salon", "restaurantly"],
  educacao: ["clinic", "estate"],
  eventos: ["salon", "estate"],
  carbono: ["gym", "clinic"],
  auto: ["gym", "clinic"],
  assistencia: ["clinic", "gym"],
  construcao: ["estate", "clinic", "gym"],
  arquitetura: ["estate", "salon"],
  imobiliaria: ["estate", "clinic", "gym"],
  viagem: ["estate", "salon"],
  generico: ["salon", "clinic", "estate"],
};

export function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export interface Blueprint { estrutura: string; hero?: string; slots: { kind: SectionKind; variant: string }[] }

/** Estrutura + variantes da página. Determinístico: mesmo slug e versão,
    mesma página; outra versão (seed) troca estrutura e variantes. */
export function composeBlueprint(input: { paleta?: string | null; slug: string; seed?: number | null; estrutura?: string | null; dirHero?: string | null }): Blueprint {
  const pool = NICHE_STRUCTURES[input.paleta ?? ""] ?? NICHE_STRUCTURES.generico;
  const seed = Math.max(0, Math.trunc(input.seed ?? 0));
  const nDirs = (NICHE_DIRECTIONS[input.paleta ?? ""] ?? NICHE_DIRECTIONS.generico).length;
  const estrutura = input.estrutura && STRUCTURES[input.estrutura]
    ? input.estrutura
    // A direção gira a cada versão (gen-service: candidata seed % nº de
    // direções); a estrutura gira a cada volta completa das direções.
    // Assim as primeiras nDirs × nEstruturas versões cobrem todos os pares.
    : pool[(hashStr(input.slug) + Math.floor(seed / nDirs)) % pool.length];
  const slots = STRUCTURES[estrutura].slots.map(({ kind, variants }) => {
    const opts = variants ?? SECTION_VARIANTS[kind];
    // Cada volta completa de direção × estrutura sorteia outras
    // variantes de seção: a versão que repete o par muda por dentro.
    const ciclo = Math.floor(seed / (nDirs * pool.length));
    const v = opts[(hashStr(`${ciclo}|${input.slug}|${kind}`) >>> 7) % opts.length];
    return { kind, variant: v };
  });
  const heroes = Array.from(new Set([input.dirHero, ...STRUCTURE_HEROES[estrutura]].filter(Boolean) as string[]));
  const hero = heroes[(hashStr(`${input.slug}|hero`) + Math.floor(seed / nDirs)) % heroes.length];
  return { estrutura, hero, slots };
}
