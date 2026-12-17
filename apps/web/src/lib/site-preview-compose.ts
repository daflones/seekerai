/* --------------------------------------------------------------------
 * COMPOSITOR DE PREVIEW — espelho de apps/gen-service/src/generate.ts
 * (composeSiteLayout). Fonte da verdade é lá; este arquivo existe pro
 * renderer poder recompor layouts via ?seed=N sem deploy nem escrita.
 * Ao mexer nos pools/needs, sincronizar os dois lados.
 * ------------------------------------------------------------------ */

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const SITE_LAYOUT_BY_NICHE: Record<string, { svc: string[]; extras: string[] }> = {
  barbearia: {
    svc: ["showcase.carousel", "index.hover", "showcase.spotlight", "feature.cards"],
    extras: ["story.manifesto", "media.beforeafter", "info.steps", "text.maskvideo", "deals.stack", "promo.cards", "cta.split", "video.billboard", "booking.bar", "plan.timetable"],
  },
  tattoo: {
    svc: ["index.hover", "showcase.spotlight", "showcase.carousel"],
    extras: ["team.roster", "finder.roster", "story.manifesto", "media.beforeafter", "media.lookbook", "info.steps", "video.billboard"],
  },
  beleza: {
    svc: ["showcase.spotlight", "showcase.carousel", "index.hover", "feature.cards"],
    extras: ["media.beforeafter", "info.steps", "team.roster", "finder.roster", "story.manifesto", "grid.bento", "video.billboard", "booking.bar", "promo.cards", "perks.bar", "plan.timetable"],
  },
  varejo: {
    svc: ["showcase.spotlight", "listing.cards", "showcase.carousel", "index.hover"],
    extras: ["grid.bento", "hero.orbit", "media.lookbook", "cta.split", "perks.bar", "category.tiles", "promo.cards"],
  },
  otica: {
    svc: ["showcase.spotlight", "listing.cards", "showcase.carousel"],
    extras: ["media.lookbook", "grid.bento", "info.steps", "perks.bar", "category.tiles", "emergency.strip"],
  },
  flora: {
    svc: ["showcase.spotlight", "listing.cards", "showcase.carousel"],
    extras: ["hero.orbit", "media.lookbook", "info.hours", "grid.bento", "category.tiles", "perks.bar"],
  },
  trattoria: {
    svc: ["menu.board", "menu.tabs", "index.hover", "feature.cards"],
    extras: ["text.maskvideo", "media.lookbook", "story.manifesto", "info.hours", "deals.stack", "promo.cards", "video.billboard", "booking.bar", "category.tiles"],
  },
  cafe: {
    svc: ["menu.board", "menu.tabs", "index.hover"],
    extras: ["text.maskvideo", "info.hours", "info.steps", "media.filmstrip", "grid.bento", "booking.bar", "promo.cards", "category.tiles"],
  },
  padaria: {
    svc: ["menu.board", "menu.tabs", "showcase.spotlight", "listing.cards"],
    extras: ["text.maskvideo", "hero.orbit", "media.filmstrip", "info.hours", "deals.stack", "promo.cards", "category.tiles", "booking.bar"],
  },
  acougue: {
    svc: ["menu.board", "menu.tabs", "showcase.spotlight", "listing.cards"],
    extras: ["media.filmstrip", "info.hours", "story.manifesto", "deals.stack", "promo.cards", "category.tiles", "perks.bar"],
  },
  mercado: {
    svc: ["menu.tabs", "menu.board", "index.hover", "listing.cards"],
    extras: ["deals.stack", "promo.cards", "media.filmstrip", "info.hours", "info.steps", "category.tiles", "perks.bar"],
  },
  clinica: {
    svc: ["index.hover", "feature.cards"],
    extras: ["info.steps", "team.roster", "finder.roster", "media.beforeafter", "grid.bento", "info.hours", "plan.timetable", "emergency.strip", "booking.bar", "perks.bar"],
  },
  studio: {
    svc: ["index.hover", "showcase.carousel"],
    extras: ["info.steps", "pricing.tiers", "story.manifesto", "grid.bento", "cta.split", "video.billboard", "plan.timetable", "finder.roster", "booking.bar"],
  },
  imobiliaria: {
    svc: ["listing.cards", "index.hover", "showcase.spotlight", "feature.cards"],
    extras: ["media.lookbook", "info.steps", "grid.bento", "info.hours", "category.tiles", "finder.roster", "booking.bar", "perks.bar"],
  },
  arquitetura: {
    svc: ["index.hover", "feature.cards"],
    extras: ["media.lookbook", "story.manifesto", "grid.bento", "info.steps"],
  },
  construcao: {
    svc: ["index.hover", "showcase.spotlight", "feature.cards"],
    extras: ["media.beforeafter", "info.steps", "story.manifesto", "info.hours", "video.billboard", "emergency.strip", "booking.bar"],
  },
  auto: {
    svc: ["index.hover", "showcase.spotlight", "feature.cards"],
    extras: ["media.beforeafter", "info.steps", "media.filmstrip", "text.maskvideo", "video.billboard", "emergency.strip"],
  },
  carbono: {
    svc: ["index.hover", "feature.cards"],
    extras: ["media.beforeafter", "info.steps", "media.lookbook", "emergency.strip"],
  },
  assistencia: {
    svc: ["index.hover", "feature.cards"],
    extras: ["info.steps", "media.beforeafter", "info.hours", "grid.bento", "emergency.strip"],
  },
  pet: {
    svc: ["showcase.spotlight", "menu.board", "listing.cards"],
    extras: ["media.filmstrip", "info.steps", "info.hours", "plan.timetable", "grid.bento", "emergency.strip", "promo.cards", "category.tiles", "booking.bar"],
  },
  farmacia: {
    svc: ["index.hover", "menu.board"],
    extras: ["info.hours", "media.filmstrip", "info.steps", "grid.bento", "emergency.strip", "promo.cards", "category.tiles", "perks.bar"],
  },
  eventos: {
    svc: ["showcase.spotlight", "index.hover", "listing.cards", "feature.cards"],
    extras: ["media.lookbook", "pricing.tiers", "story.manifesto", "info.steps", "video.billboard", "finder.roster", "promo.cards", "plan.timetable", "booking.bar"],
  },
  hotel: {
    svc: ["listing.cards", "showcase.spotlight", "index.hover", "feature.cards"],
    extras: ["media.lookbook", "text.maskvideo", "info.hours", "story.manifesto", "video.billboard", "booking.bar", "category.tiles", "promo.cards", "perks.bar"],
  },
  educacao: {
    svc: ["index.hover", "listing.cards", "feature.cards"],
    extras: ["info.steps", "pricing.tiers", "grid.bento", "cta.split", "category.tiles", "finder.roster", "plan.timetable", "perks.bar"],
  },
  corporativo: {
    svc: ["index.hover", "feature.cards"],
    extras: ["story.manifesto", "info.steps", "team.roster", "finder.roster", "grid.bento", "perks.bar", "booking.bar"],
  },
  viagem: {
    svc: ["index.hover", "listing.cards", "feature.cards"],
    extras: ["media.lookbook", "story.manifesto", "info.steps", "cta.split", "category.tiles", "booking.bar"],
  },
  generico: {
    svc: ["showcase.spotlight", "index.hover", "feature.cards"],
    extras: ["media.filmstrip", "info.steps", "info.hours", "grid.bento", "perks.bar", "promo.cards", "booking.bar", "category.tiles"],
  },
};
const SITE_LAYOUT_DEFAULT = { svc: ["index.hover"], extras: ["media.filmstrip", "info.steps", "info.hours"] };
const SITE_LAYOUT_ALIAS: Record<string, string> = {
  restaurante: "trattoria", hamburgueria: "trattoria", pizzaria: "trattoria",
  lanchonete: "trattoria", cafeteria: "cafe", salao: "beleza",
  estetica: "beleza", lavaruto: "auto", lavacar: "auto", lavarapido: "auto",
  lavagem: "auto", oficina: "auto", loja: "varejo", consultorio: "clinica",
};

const REVIEW_VARIANT_POOL = ["reviews.wall", "proof.spotlight", "quote.feature", "default"];
const GALLERY_VARIANT_POOL = ["media.lookbook", "media.filmstrip", "default"];
const CONTACT_VARIANT_POOL = ["map.split", "default"];

function siteExtraHasData(id: string, config: Record<string, unknown>): boolean {
  const arr = (k: string) => (Array.isArray(config[k]) ? config[k] as unknown[] : []);
  const fotos = isRecord(config.fotos) ? config.fotos : {};
  const galeria = Array.isArray(fotos.galeria) ? fotos.galeria.length : 0;
  const temHero = typeof fotos.hero === "string" && Boolean(fotos.hero);
  const fotosTotal = arr("igFeed").length + galeria;
  switch (id) {
    case "showcase.spotlight":
    case "showcase.carousel":
      return arr("servicos").filter((s) => isRecord(s) && typeof s.foto === "string" && s.foto).length >= 2;
    case "grid.bento": return arr("diferenciais").length >= 2 && (fotosTotal >= 2 || temHero);
    case "deals.stack": return arr("ofertas").length >= 2;
    case "cta.split": return fotosTotal >= 1 || temHero;
    case "media.lookbook": return fotosTotal >= 3;
    case "media.beforeafter": return Array.isArray(config.compare) && Boolean(config.compare[0] && config.compare[1]);
    case "index.hover": case "menu.board": return arr("servicos").length >= 3;
    case "pricing.tiers": return arr("ofertas").length >= 2;
    case "info.hours": return arr("horariosLabel").length > 0;
    case "story.manifesto": {
      const h = isRecord(config.historia) ? config.historia : null;
      return Boolean(h?.titulo || (Array.isArray(h?.paragrafos) && h.paragrafos[0]) || config.tagline);
    }
    case "team.roster": return arr("profissionais").length > 0;
    case "proof.spotlight": case "quote.feature": {
      const av = isRecord(config.avaliacoes) ? config.avaliacoes : null;
      return Array.isArray(av?.itens) && av.itens.length > 0;
    }
    case "reviews.wall": {
      const av = isRecord(config.avaliacoes) ? config.avaliacoes : null;
      return Array.isArray(av?.itens) && av.itens.length >= 3;
    }
    case "map.split": {
      const ct = isRecord(config.contato) ? config.contato : null;
      return Boolean(ct?.endereco);
    }
    case "video.billboard": return arr("videos").length > 0;
    case "info.steps": return true;
    case "text.maskvideo": return arr("videos").length > 0 || temHero || galeria > 0;
    case "media.filmstrip": return arr("igFeed").length + galeria >= 4;
    case "hero.orbit": return arr("igFeed").length + galeria >= 2;
    case "booking.bar": return true;
    case "menu.tabs": case "listing.cards": return arr("servicos").length >= 3;
    case "perks.bar": return arr("diferenciais").length >= 3;
    case "emergency.strip": {
      const ct = isRecord(config.contato) ? config.contato : null;
      return Boolean(ct?.whatsapp || ct?.telefone);
    }
    case "finder.roster": return arr("profissionais").length > 0;
    case "plan.timetable": {
      const h = isRecord(config.horarios) ? config.horarios : null;
      return Boolean(h && Object.values(h).some((v) => Array.isArray(v) && v.length));
    }
    case "feature.cards":
      return arr("servicos").filter((s) => isRecord(s) && typeof s.foto === "string" && s.foto).length >= 2 || galeria >= 2;
    case "promo.cards": return arr("ofertas").length >= 2;
    case "category.tiles": {
      const cats = new Set(arr("servicos").map((s) => isRecord(s) ? s.categoria : null).filter(Boolean));
      return cats.size >= 2;
    }
    default: return false;
  }
}

function seededShuffle<T>(list: T[], seed: number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const j = seed % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type PreviewLayout = {
  hero?: string; services?: string; reviews?: string; gallery?: string; contact?: string; extras: string[]; order?: string[];
};

const HERO_POOLS: Record<string, string[]> = {
  trattoria: ["centered", "split", "editorial"],
  cafe: ["centered", "split", "editorial"],
  padaria: ["centered", "split", "editorial"],
  restaurante: ["centered", "split", "editorial"],
  mercado: ["editorial", "split", "centered"],
  clinica: ["editorial", "split", "collage"],
  beleza: ["editorial", "collage", "split"],
  imobiliaria: ["split", "collage", "editorial"],
  arquitetura: ["split", "collage", "editorial"],
  studio: ["collage", "editorial", "centered"],
  tattoo: ["collage", "editorial", "split"],
  varejo: ["editorial", "collage", "split"],
  otica: ["editorial", "split", "collage"],
  auto: ["split", "editorial", "collage"],
  lavacar: ["split", "editorial", "collage"],
  lavarapido: ["split", "editorial", "collage"],
  lavaruto: ["split", "editorial", "collage"],
};
const HERO_DEFAULT = ["editorial", "editorial", "split", "collage", "centered"];

const ORDER_GROUPS: Record<string, string[][]> = {
  trattoria: [["marquee", "sobre"], ["servicos", "ofertas"], ["moment", "galeria"], ["avaliacoes"], ["diferenciais", "equipe", "ig"]],
  cafe: [["marquee", "sobre"], ["servicos", "ofertas"], ["moment", "galeria"], ["avaliacoes"], ["diferenciais", "equipe", "ig"]],
  padaria: [["marquee", "sobre"], ["servicos", "ofertas"], ["moment", "galeria"], ["avaliacoes"], ["diferenciais", "equipe", "ig"]],
  restaurante: [["marquee", "sobre"], ["servicos", "ofertas"], ["moment", "galeria"], ["avaliacoes"], ["diferenciais", "equipe", "ig"]],
  mercado: [["marquee", "sobre"], ["servicos", "ofertas"], ["moment", "galeria"], ["avaliacoes"], ["diferenciais", "equipe", "ig"]],
  clinica: [["marquee", "diferenciais"], ["sobre", "servicos"], ["equipe"], ["moment", "galeria"], ["avaliacoes", "ig"]],
  beleza: [["marquee", "sobre"], ["servicos", "diferenciais"], ["moment", "galeria"], ["equipe", "avaliacoes"], ["ig"]],
  imobiliaria: [["marquee", "servicos"], ["moment", "galeria"], ["sobre", "diferenciais"], ["avaliacoes", "equipe"], ["ig"]],
  arquitetura: [["marquee", "servicos"], ["moment", "galeria"], ["sobre", "diferenciais"], ["avaliacoes", "equipe"], ["ig"]],
  studio: [["marquee", "servicos"], ["moment", "galeria"], ["diferenciais", "equipe"], ["avaliacoes"], ["sobre", "ig"]],
  tattoo: [["marquee", "moment", "galeria"], ["sobre", "equipe"], ["servicos"], ["avaliacoes"], ["ig"]],
  varejo: [["marquee", "servicos", "ofertas"], ["moment", "galeria"], ["diferenciais"], ["avaliacoes", "equipe"], ["sobre", "ig"]],
  otica: [["marquee", "servicos", "ofertas"], ["moment", "galeria"], ["diferenciais"], ["avaliacoes", "equipe"], ["sobre", "ig"]],
  auto: [["marquee", "servicos"], ["moment", "galeria"], ["diferenciais"], ["avaliacoes"], ["sobre", "equipe", "ig"]],
  lavacar: [["marquee", "servicos"], ["moment", "galeria"], ["diferenciais"], ["avaliacoes"], ["sobre", "equipe", "ig"]],
  lavarapido: [["marquee", "servicos"], ["moment", "galeria"], ["diferenciais"], ["avaliacoes"], ["sobre", "equipe", "ig"]],
  lavaruto: [["marquee", "servicos"], ["moment", "galeria"], ["diferenciais"], ["avaliacoes"], ["sobre", "equipe", "ig"]],
};
const ORDER_DEFAULT = [["marquee", "sobre"], ["servicos", "ofertas"], ["moment", "galeria"], ["diferenciais", "equipe"], ["avaliacoes", "ig"]];

export function composeSiteLayoutPreview(config: Record<string, unknown>, paleta: string, seed: number): PreviewLayout {
  const pool = SITE_LAYOUT_BY_NICHE[paleta] ?? SITE_LAYOUT_BY_NICHE[SITE_LAYOUT_ALIAS[paleta] ?? ""] ?? SITE_LAYOUT_DEFAULT;
  const PHOTO_BANDS = new Set(["media.lookbook", "media.filmstrip", "hero.orbit"]);
  const pickVariant = (cands: string[], s: number): string | undefined => {
    for (const id of seededShuffle(cands, s)) {
      if (id === "default") return undefined;
      if (siteExtraHasData(id, config)) return id;
    }
    return undefined;
  };
  const hero = seededShuffle(HERO_POOLS[paleta] ?? HERO_POOLS[SITE_LAYOUT_ALIAS[paleta] ?? ""] ?? HERO_DEFAULT, seed ^ 0x2fa9)[0];
  const services = pickVariant([...pool.svc, "default"], seed ^ 0x9e37);
  const reviews = pickVariant(REVIEW_VARIANT_POOL, seed ^ 0x51a7);
  const gallery = pickVariant(GALLERY_VARIANT_POOL, seed ^ 0x33f1);
  const contact = pickVariant(CONTACT_VARIANT_POOL, seed ^ 0x7c4d);
  const extras: string[] = [];
  let photoBand = Boolean(gallery);
  const EXCLUSIVE = [
    new Set(["deals.stack", "promo.cards"]),
    new Set(["team.roster", "finder.roster"]),
    new Set(["info.hours", "plan.timetable"]),
    new Set(["text.maskvideo", "video.billboard"]),
    new Set(["story.manifesto", "text.maskvideo"]),
    new Set(["booking.bar", "cta.split"]),
    new Set(["grid.bento", "perks.bar"]),
  ];
  for (const id of seededShuffle(pool.extras, seed)) {
    if (extras.length >= 5) break;
    if (id === services) continue;
    if (!siteExtraHasData(id, config)) continue;
    if (EXCLUSIVE.some((g) => g.has(id) && extras.some((e) => g.has(e)))) continue;
    if (PHOTO_BANDS.has(id)) { if (photoBand) continue; photoBand = true; }
    extras.push(id);
  }
  const groups = ORDER_GROUPS[paleta] ?? ORDER_GROUPS[SITE_LAYOUT_ALIAS[paleta] ?? ""] ?? ORDER_DEFAULT;
  const middle = groups.flatMap((g, gi) => seededShuffle(g, seed ^ (0x5bd1 + gi * 7919)));
  const order = ["quickbook", "stats", ...middle];
  let slot = 2 + (seed % Math.max(2, middle.length - 2));
  for (const id of extras) {
    slot = Math.min(order.length, Math.max(2, slot + (seed % 3) + 1));
    order.splice(slot, 0, `x:${id}`);
    slot += 1 + (seed % 2);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  order.push("contato", "faq", "banner");
  return { hero, services, reviews, gallery, contact, extras, order };
}
