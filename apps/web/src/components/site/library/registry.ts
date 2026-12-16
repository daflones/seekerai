/* Catálogo de elementos componíveis — o config.layout do site é uma
   lista de ids daqui. `needs` = dados mínimos pro elemento renderizar
   (senão ele devolve null e o slot some). `niches` = afinidade — a IA
   compõe a partir do subconjunto do nicho; "todos" = candidato geral. */

import type { ComponentType } from "react";
import type { SiteConfig } from "@/lib/sites";
import {
  BeforeAfter, BentoGrid, BookingBar, CategoryTiles, CursorIndex, DealsStack,
  EmergencyStrip, FeatureCards, FilmStrip, FinderRoster, HeroOrbit,
  HoursStatus, ListingCards, LookbookRail, Manifesto, MapSplit, MaskHeadline,
  MenuBoard, MenuTabs, PerksBar, PlanTimetable, PricingTiers, PromoCards,
  QuoteFeature, ReviewsSpotlight, ReviewsWall, RosterList,
  Showcase, ShowcaseCarousel, SplitCta, StepsFlow, VideoBillboard, type ElCtx,
} from "./index";

/** Ids que APRESENTAM serviços — quando um aparece em config.layout.services
    ele renderiza no lugar da seção de serviços padrão (não no extras). */
export const SERVICE_VARIANTS = [
  "showcase.spotlight", "showcase.carousel", "index.hover", "menu.board",
  "menu.tabs", "listing.cards", "feature.cards",
];
/** Variantes da seção de avaliações (config.layout.reviews). */
export const REVIEW_VARIANTS = ["reviews.wall", "proof.spotlight", "quote.feature"];
/** Variantes da galeria (config.layout.gallery). */
export const GALLERY_VARIANTS = ["media.lookbook", "media.filmstrip"];
/** Variante do bloco de contato/localização (config.layout.contact). */
export const CONTACT_VARIANTS = ["map.split"];

export interface ElementMeta {
  /** Dados que o elemento precisa pra existir. */
  needs?: "fotos" | "videos" | "servicos" | "servicosFoto" | "reviews" | "pros" | "horarios" | "ofertas" | "historia" | "compare" | "diferenciais" | "endereco" | "contato" | "difs" | "categorias";
  /** Nichos com afinidade — ausente = serve pra qualquer nicho. */
  niches?: string[];
  render: ComponentType<{ ctx: ElCtx }>;
}

export const ELEMENT_REGISTRY: Record<string, ElementMeta> = {
  "showcase.spotlight": { needs: "servicosFoto", render: Showcase,
    niches: ["varejo", "otica", "flora", "mercado", "padaria", "acougue", "trattoria", "cafe", "imobiliaria", "arquitetura", "pet"] },
  "showcase.carousel": { needs: "servicosFoto", render: ShowcaseCarousel,
    niches: ["barbearia", "varejo", "otica", "beleza", "tattoo", "pet", "studio"] },
  "grid.bento": { needs: "diferenciais", render: BentoGrid },
  "deals.stack": { needs: "ofertas", render: DealsStack,
    niches: ["mercado", "acougue", "pet", "padaria", "cafe", "trattoria", "barbearia", "beleza", "varejo"] },
  "cta.split": { needs: "fotos", render: SplitCta },
  "media.lookbook": { needs: "fotos", render: LookbookRail,
    niches: ["varejo", "tattoo", "barbearia", "beleza", "arquitetura", "imobiliaria", "hotel", "eventos", "studio", "flora"] },
  "media.beforeafter": { needs: "compare", render: BeforeAfter,
    niches: ["tattoo", "barbearia", "beleza", "carbono", "auto", "construcao", "clinica", "studio"] },
  "index.hover": { needs: "servicos", render: CursorIndex,
    niches: ["varejo", "tattoo", "arquitetura", "imobiliaria", "corporativo", "beleza", "barbearia"] },
  "menu.board": { needs: "servicos", render: MenuBoard,
    niches: ["trattoria", "cafe", "padaria", "acougue", "mercado", "barbearia", "beleza", "tattoo", "clinica"] },
  "pricing.tiers": { needs: "ofertas", render: PricingTiers,
    niches: ["studio", "clinica", "beleza", "eventos", "educacao", "corporativo", "hotel", "barbearia"] },
  "info.hours": { needs: "horarios", render: HoursStatus },
  "story.manifesto": { needs: "historia", render: Manifesto,
    niches: ["tattoo", "barbearia", "arquitetura", "eventos", "hotel", "studio", "generico"] },
  "team.roster": { needs: "pros", render: RosterList,
    niches: ["tattoo", "barbearia", "beleza", "studio", "clinica", "corporativo"] },
  "proof.spotlight": { needs: "reviews", render: ReviewsSpotlight },
  "reviews.wall": { needs: "reviews", render: ReviewsWall },
  "quote.feature": { needs: "reviews", render: QuoteFeature,
    niches: ["beleza", "clinica", "hotel", "eventos", "corporativo", "educacao", "studio", "arquitetura", "barbearia", "tattoo"] },
  "map.split": { needs: "endereco", render: MapSplit },
  "video.billboard": { needs: "videos", render: VideoBillboard,
    niches: ["barbearia", "tattoo", "beleza", "eventos", "hotel", "studio", "trattoria", "auto", "construcao"] },
  "info.steps": { render: StepsFlow,
    niches: ["studio", "clinica", "auto", "assistencia", "construcao", "educacao", "corporativo", "pet", "beleza"] },
  "text.maskvideo": { needs: "fotos", render: MaskHeadline,
    niches: ["trattoria", "cafe", "padaria", "barbearia", "tattoo", "eventos", "hotel", "studio", "flora"] },
  "media.filmstrip": { needs: "fotos", render: FilmStrip },
  "hero.orbit": { needs: "fotos", render: HeroOrbit,
    niches: ["varejo", "beleza", "flora", "padaria", "cafe", "pet", "otica"] },
  /* ---- Onda 3 — vocabulário ThemeWagon por nicho ---- */
  "booking.bar": { render: BookingBar,
    niches: ["trattoria", "cafe", "padaria", "hotel", "clinica", "eventos", "beleza", "barbearia", "studio", "imobiliaria", "construcao", "pet"] },
  "menu.tabs": { needs: "servicos", render: MenuTabs,
    niches: ["trattoria", "cafe", "padaria", "acougue", "mercado", "barbearia", "beleza", "farmacia", "pet"] },
  "listing.cards": { needs: "servicos", render: ListingCards,
    niches: ["imobiliaria", "hotel", "varejo", "otica", "educacao", "flora", "mercado", "viagem"] },
  "perks.bar": { needs: "difs", render: PerksBar },
  "emergency.strip": { needs: "contato", render: EmergencyStrip,
    niches: ["clinica", "auto", "assistencia", "pet", "farmacia", "construcao", "carbono", "otica"] },
  "finder.roster": { needs: "pros", render: FinderRoster,
    niches: ["clinica", "beleza", "studio", "educacao", "tattoo", "corporativo", "eventos", "imobiliaria"] },
  "plan.timetable": { needs: "horarios", render: PlanTimetable,
    niches: ["studio", "educacao", "clinica", "barbearia", "beleza", "pet", "eventos"] },
  "feature.cards": { needs: "servicosFoto", render: FeatureCards,
    niches: ["clinica", "construcao", "corporativo", "educacao", "auto", "assistencia", "beleza", "carbono", "imobiliaria", "arquitetura", "viagem", "eventos", "hotel", "trattoria"] },
  "promo.cards": { needs: "ofertas", render: PromoCards,
    niches: ["trattoria", "cafe", "padaria", "acougue", "mercado", "varejo", "otica", "farmacia", "barbearia", "beleza", "pet", "eventos", "hotel"] },
  "category.tiles": { needs: "categorias", render: CategoryTiles,
    niches: ["varejo", "otica", "flora", "mercado", "educacao", "imobiliaria", "hotel", "trattoria", "farmacia", "padaria", "acougue", "pet"] },
};

/* Renderiza a seção do layout — false quando faltam os dados mínimos. */
export function hasData(id: string, cfg: SiteConfig): boolean {
  const need = ELEMENT_REGISTRY[id]?.needs;
  if (!need) return true;
  switch (need) {
    case "fotos": return (cfg.igFeed?.length ?? 0) + cfg.fotos.galeria.length >= 3;
    case "videos": return (cfg.videos?.length ?? 0) > 0;
    case "servicos": return (cfg.servicos?.length ?? 0) >= 3;
    case "servicosFoto": return (cfg.servicos ?? []).filter((s) => s.foto).length >= 2;
    case "reviews": return (cfg.avaliacoes?.itens?.length ?? 0) > 0;
    case "pros": return (cfg.profissionais?.length ?? 0) > 0;
    case "horarios": return (cfg.horariosLabel?.length ?? 0) > 0;
    case "ofertas": return (cfg.ofertas?.length ?? 0) >= 2;
    case "historia": return Boolean(cfg.historia?.titulo || cfg.historia?.paragrafos?.[0] || cfg.tagline);
    case "compare": return Boolean(cfg.compare?.[0] && cfg.compare[1]);
    case "diferenciais": return (cfg.diferenciais?.length ?? 0) >= 2
      && ((cfg.igFeed?.length ?? 0) + cfg.fotos.galeria.length >= 2 || Boolean(cfg.fotos.hero));
    case "endereco": return Boolean(cfg.contato.endereco);
    case "contato": return Boolean(cfg.contato.whatsapp || cfg.contato.telefone);
    case "difs": return (cfg.diferenciais?.length ?? 0) >= 3;
    case "categorias": {
      const cats = new Set((cfg.servicos ?? []).map((s) => s.categoria).filter(Boolean));
      return cats.size >= 2;
    }
    default: return true;
  }
}
