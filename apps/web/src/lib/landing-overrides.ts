import { z } from "zod";
import type { CSSProperties } from "react";
import type { Lang } from "@/lib/i18n/shared";
import { LANDING_LANGS } from "@/lib/landing-content";

// Overrides do editor visual da landing (/admin/landing → "Editor visual").
// Cada elemento editável tem um `data-lid` estável no markup. Overrides de
// texto são por idioma; os de estilo viram CSS inline sanitizado (whitelist
// abaixo); `hidden` tira do render; `order` reordena as seções do <main>;
// `pos` libera o elemento do fluxo (absolute dentro da seção, edição
// livre estilo Figma); `blocks` são blocos novos (banner/texto/CTA/cartões)
// posicionados na ordem como "custom:<id>". Salvo em
// app_settings.landing_overrides via RPC configure_landing_overrides
// (admin only + audit_log).

const SIZE = /^\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw|svh|ch)$/;
const COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d\s.,%]{1,48}\)|hsla?\(\s*[\d\s.,%]{1,48}\)|transparent|currentColor|var\(--[\w-]{1,40}\)|linear-gradient\([^()]{1,240}\))$/;
const BOX = /^(\d{1,4}(\.\d{1,2})?(px|rem|em|%)(\s+|$)){1,4}$/;
const LANGS = z.enum(["pt", "en", "es", "fr", "de", "it"]);

const styleSchema = z.object({
  fontSize: z.string().regex(SIZE).optional(),
  fontWeight: z.number().int().min(100).max(900).optional(),
  lineHeight: z.union([z.number().min(.8).max(3), z.string().regex(SIZE)]).optional(),
  letterSpacing: z.string().regex(/^-?\d{1,3}(\.\d{1,2})?(px|rem|em)$/).optional(),
  color: z.string().regex(COLOR).optional(),
  background: z.string().regex(COLOR).optional(),
  padding: z.string().regex(BOX).optional(),
  marginTop: z.string().regex(SIZE).optional(),
  marginBottom: z.string().regex(SIZE).optional(),
  borderRadius: z.string().regex(/^(\d{1,4}(\.\d{1,2})?(px|rem|em|%)(\s+|$)){1,4}$/).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
  gap: z.string().regex(SIZE).optional(),
  maxWidth: z.string().regex(SIZE).optional(),
  minHeight: z.string().regex(SIZE).optional(),
  zIndex: z.number().int().min(0).max(60).optional(),
}).strict();

export type LandingStyle = z.infer<typeof styleSchema>;

// Posição livre (modo "Figma"): elemento vira absoluto dentro da seção —
// x/w em % da largura dela, y em px a partir do topo.
const posSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(20000),
  w: z.number().min(1).max(100).optional(),
}).strict();

export type LandingPos = z.infer<typeof posSchema>;

const elementSchema = z.object({
  hidden: z.boolean().optional(),
  style: styleSchema.optional(),
  text: z.partialRecord(LANGS, z.string().max(600)).optional(),
  pos: posSchema.optional(),
}).strict();

const sectionSchema = z.object({
  hidden: z.boolean().optional(),
  style: styleSchema.optional(),
}).strict();

const blockContentSchema = z.object({
  eyebrow: z.string().max(120).optional(),
  title: z.string().max(220).optional(),
  text: z.string().max(1500).optional(),
  ctaLabel: z.string().max(80).optional(),
  ctaHref: z.string().max(500).regex(/^(\/|https:\/\/)/).optional(),
  items: z.array(z.object({ title: z.string().max(120), text: z.string().max(500) }).strict()).max(6).optional(),
}).strict();

export type LandingBlockContent = z.infer<typeof blockContentSchema>;

const blockSchema = z.object({
  id: z.string().regex(/^blk_[a-z0-9]{4,24}$/),
  type: z.enum(["banner", "richtext", "cta", "cards"]),
  hidden: z.boolean().optional(),
  style: styleSchema.optional(),
  i18n: z.partialRecord(LANGS, blockContentSchema).optional(),
}).strict();

export type LandingBlock = z.infer<typeof blockSchema>;

export const LID = /^[a-z][a-z0-9]*(\.[a-z0-9_]+){1,4}$/;
export const SECTION_LID = /^sec:[a-z0-9-]{1,30}$/;

export const landingOverridesSchema = z.object({
  version: z.literal(1),
  order: z.array(z.string().regex(/^[a-z][a-z0-9-]{1,30}$|^custom:blk_[a-z0-9]{4,24}$/)).max(40),
  sections: z.record(z.string().regex(SECTION_LID), sectionSchema),
  elements: z.record(z.string().regex(LID), elementSchema),
  blocks: z.array(blockSchema).max(12),
}).strict();

export type LandingOverrides = z.infer<typeof landingOverridesSchema>;

export const EMPTY_OVERRIDES: LandingOverrides = { version: 1, order: [], sections: {}, elements: {}, blocks: [] };

export function parseLandingOverrides(value: unknown): LandingOverrides {
  const parsed = landingOverridesSchema.safeParse(value);
  return parsed.success ? parsed.data : EMPTY_OVERRIDES;
}

// Seções reordenáveis do <main>. footer/sticky ficam fora da ordem mas têm
// lid próprio para ocultar/estilizar.
export const DEFAULT_SECTION_ORDER = [
  "hero", "proof", "journey", "niches", "showcase", "video",
  "copilot", "demo", "tools", "pricing", "faq", "final",
] as const;

export const SECTION_LABELS: Record<string, string> = {
  hero: "Topo (hero)", proof: "Prova social", journey: "Como funciona",
  niches: "Nichos + abordagem", showcase: "Vitrine de sites", video: "Vídeo",
  copilot: "Copiloto IA", demo: "Busca demo", tools: "Ferramentas",
  pricing: "Planos/preços", faq: "Perguntas", final: "CTA final",
  footer: "Rodapé", sticky: "CTA fixo (mobile)",
};

export function landingOrder(ov: LandingOverrides): string[] {
  const known = new Set<string>([...DEFAULT_SECTION_ORDER, ...ov.blocks.map((b) => `custom:${b.id}`)]);
  const order = ov.order.filter((key) => known.has(key));
  for (const key of DEFAULT_SECTION_ORDER) if (!order.includes(key)) order.push(key);
  for (const b of ov.blocks) { const key = `custom:${b.id}`; if (!order.includes(key)) order.push(key); }
  return order;
}

export function ovSection(ov: LandingOverrides, lid: string) { return ov.sections[lid]; }
export function ovElement(ov: LandingOverrides, lid: string) { return ov.elements[lid]; }

// Seção dona do elemento: "hero.title" → "sec:hero"; "custom.blk_x.title"
// → "custom:blk_x". Usada pra achar o contexto de posição absoluta.
export function ovSectionKey(lid: string): string | null {
  const seg = lid.split(".");
  if (seg[0] === "custom") return seg[1] ? `custom:${seg[1]}` : null;
  return seg.length > 1 ? `sec:${seg[0]}` : null;
}

// Prefixo dos lids-filho de uma seção — inverso de ovSectionKey.
function childPrefix(sectionLid: string): string {
  return sectionLid.startsWith("custom:") ? `custom.${sectionLid.slice(7)}.` : `${sectionLid.slice(4)}.`;
}

// A seção tem algum filho em posição livre? Então ela vira o contexto
// (position:relative) pro absolute dos filhos.
export function ovHasPositioned(ov: LandingOverrides, sectionLid: string): boolean {
  const prefix = childPrefix(sectionLid);
  return Object.keys(ov.elements).some((k) => k.startsWith(prefix) && ov.elements[k]?.pos != null);
}

function styleOf(style: LandingStyle | undefined): CSSProperties | undefined {
  if (!style) return undefined;
  return style as CSSProperties;
}

// Props espalhadas nos elementos: data-lid + estilo inline + posição livre
// (absolute dentro da seção) + hidden (quando não está no modo builder —
// lá o bridge esconde visualmente pra poder reativar sem recarregar).
export function ovProps(ov: LandingOverrides, lid: string, builder = false) {
  const el = ov.elements[lid] ?? ov.sections[lid];
  const hidden = el?.hidden === true && !builder;
  const style: CSSProperties = { ...styleOf(el?.style) };
  const pos = ov.elements[lid]?.pos;
  if (pos) {
    style.position = "absolute";
    style.left = `${pos.x}%`;
    style.top = `${pos.y}px`;
    if (pos.w != null) style.width = `${pos.w}%`;
    if (style.zIndex == null) style.zIndex = 2;
  }
  if ((lid.startsWith("sec:") || lid.startsWith("custom:"))
    && ovHasPositioned(ov, lid) && style.position == null) {
    style.position = "relative";
  }
  if (hidden) style.display = "none";
  return { "data-lid": lid, style: Object.keys(style).length ? style : undefined };
}

export function ovText(ov: LandingOverrides, lid: string, lang: Lang, fallback: string): string {
  return ov.elements[lid]?.text?.[lang] ?? fallback;
}

export function ovHidden(ov: LandingOverrides, lid: string): boolean {
  return (ov.elements[lid]?.hidden ?? ov.sections[lid]?.hidden) === true;
}

// Catálogo dos elementos editáveis — usado pelo inspector do editor pra
// mostrar rótulos e saber quais lids aceitam texto (kind "text"). Containers
// e seções só expõem estilo/ocultar.
export type EditableKind = "section" | "text" | "container";
export const LANDING_EDITABLE: Record<string, { kind: EditableKind; label: string }> = {
  "sec:hero": { kind: "section", label: "Topo (hero)" },
  "hero.kicker": { kind: "text", label: "Selo do topo" },
  "hero.title": { kind: "text", label: "Título principal" },
  "hero.accent": { kind: "text", label: "Título — destaque" },
  "hero.desc": { kind: "text", label: "Descrição" },
  "hero.ctaPrimary": { kind: "text", label: "Botão principal" },
  "hero.ctaPreview": { kind: "text", label: "Botão secundário" },
  "hero.speed": { kind: "text", label: "Selo de velocidade" },
  "hero.check1": { kind: "text", label: "Check 1" },
  "hero.check2": { kind: "text", label: "Check 2" },
  "hero.note": { kind: "text", label: "Nota pequena" },
  "hero.priceFrom": { kind: "text", label: "Preço 'a partir de'" },
  "hero.visual": { kind: "container", label: "Visual do hero" },
  "hero.audienceLabel": { kind: "text", label: "Público — rótulo" },
  "hero.aud1": { kind: "text", label: "Público 1" },
  "hero.aud2": { kind: "text", label: "Público 2" },
  "hero.aud3": { kind: "text", label: "Público 3" },
  "hero.aud4": { kind: "text", label: "Público 4" },

  "sec:proof": { kind: "section", label: "Prova social" },
  "proof.found": { kind: "text", label: "Contador de leads — texto" },
  "proof.sites": { kind: "text", label: "Contador de sites — texto" },
  "proof.note": { kind: "text", label: "Nota da prova social" },

  "sec:journey": { kind: "section", label: "Como funciona" },
  "journey.kicker": { kind: "text", label: "Eyebrow" },
  "journey.title": { kind: "text", label: "Título" },
  "journey.desc": { kind: "text", label: "Descrição" },
  "journey.step0.title": { kind: "text", label: "Passo 1 — título" },
  "journey.step0.time": { kind: "text", label: "Passo 1 — tempo" },
  "journey.step1.title": { kind: "text", label: "Passo 2 — título" },
  "journey.step1.time": { kind: "text", label: "Passo 2 — tempo" },
  "journey.step2.title": { kind: "text", label: "Passo 3 — título" },
  "journey.step2.time": { kind: "text", label: "Passo 3 — tempo" },
  "journey.step3.title": { kind: "text", label: "Passo 4 — título" },
  "journey.step3.time": { kind: "text", label: "Passo 4 — tempo" },
  "journey.panel.title": { kind: "text", label: "Painel — título" },
  "journey.panel.body": { kind: "text", label: "Painel — descrição" },
  "journey.panel.detail": { kind: "text", label: "Painel — destaque" },
  "journey.panel.cta": { kind: "text", label: "Painel — CTA" },
  "journey.example": { kind: "text", label: "Rótulo 'exemplo'" },
  "journey.total": { kind: "text", label: "Tempo total" },

  "sec:niches": { kind: "section", label: "Sites por nicho" },
  "niches.kicker": { kind: "text", label: "Eyebrow" },
  "niches.title": { kind: "text", label: "Título" },
  "niches.desc": { kind: "text", label: "Descrição" },
  "niches.aiTitle": { kind: "text", label: "Título das fontes IA" },
  "niches.src0": { kind: "text", label: "Fonte 1" },
  "niches.src1": { kind: "text", label: "Fonte 2" },
  "niches.src2": { kind: "text", label: "Fonte 3" },
  "niches.src3": { kind: "text", label: "Fonte 4" },
  "niches.ctrl0": { kind: "text", label: "Nicho 1 — botão" },
  "niches.ctrl1": { kind: "text", label: "Nicho 2 — botão" },
  "niches.ctrl2": { kind: "text", label: "Nicho 3 — botão" },
  "niches.ctrl3": { kind: "text", label: "Nicho 4 — botão" },
  "niches.mock.brand": { kind: "text", label: "Mockup — marca" },
  "niches.mock.headline": { kind: "text", label: "Mockup — manchete" },
  "niches.mock.tagline": { kind: "text", label: "Mockup — tagline" },
  "niches.mock.cta": { kind: "text", label: "Mockup — botão" },
  "niches.featuresTitle": { kind: "text", label: "Painel — título" },
  "niches.f0": { kind: "text", label: "Recurso 1" },
  "niches.f1": { kind: "text", label: "Recurso 2" },
  "niches.f2": { kind: "text", label: "Recurso 3" },
  "niches.f3": { kind: "text", label: "Recurso 4" },
  "niches.f4": { kind: "text", label: "Recurso 5" },
  "niches.f5": { kind: "text", label: "Recurso 6" },
  "niches.note": { kind: "text", label: "Nota" },
  "niches.cta": { kind: "text", label: "Botão" },

  "sec:outreach": { kind: "section", label: "Abordagem com contexto" },
  "out.kicker": { kind: "text", label: "Eyebrow" },
  "out.title": { kind: "text", label: "Título" },
  "out.desc": { kind: "text", label: "Descrição" },
  "out.point0": { kind: "text", label: "Benefício 1" },
  "out.point1": { kind: "text", label: "Benefício 2" },
  "out.point2": { kind: "text", label: "Benefício 3" },
  "out.genericLabel": { kind: "text", label: "Mensagem genérica — rótulo" },
  "out.generic": { kind: "text", label: "Mensagem genérica" },
  "out.personalLabel": { kind: "text", label: "Mensagem personalizada — rótulo" },
  "out.note": { kind: "text", label: "Nota" },

  "sec:showcase": { kind: "section", label: "Vitrine de sites" },
  "showcase.kicker": { kind: "text", label: "Eyebrow" },
  "showcase.title": { kind: "text", label: "Título" },
  "showcase.desc": { kind: "text", label: "Descrição" },
  "showcase.live": { kind: "text", label: "Selo 'ao vivo'" },
  "showcase.original": { kind: "text", label: "Legenda do site" },
  "showcase.preview": { kind: "text", label: "Botão de prévia" },

  "sec:video": { kind: "section", label: "Vídeo" },
  "video.kicker": { kind: "text", label: "Eyebrow" },
  "video.title": { kind: "text", label: "Título" },
  "video.desc": { kind: "text", label: "Descrição" },
  "video.play": { kind: "text", label: "Botão play" },
  "video.note": { kind: "text", label: "Nota do player" },

  "sec:copilot": { kind: "section", label: "Copiloto IA" },
  "cop.kicker": { kind: "text", label: "Eyebrow" },
  "cop.title": { kind: "text", label: "Título" },
  "cop.desc": { kind: "text", label: "Descrição" },
  "cop.prompt0": { kind: "text", label: "Pergunta 1" },
  "cop.prompt1": { kind: "text", label: "Pergunta 2" },
  "cop.prompt2": { kind: "text", label: "Pergunta 3" },
  "cop.assistant": { kind: "text", label: "Nome do assistente" },
  "cop.context": { kind: "text", label: "Contexto" },
  "cop.note": { kind: "text", label: "Nota do rodapé" },

  "sec:demo": { kind: "section", label: "Busca demo" },
  "demo.eyebrow": { kind: "text", label: "Eyebrow" },
  "demo.title": { kind: "text", label: "Título" },
  "demo.desc": { kind: "text", label: "Descrição" },

  "sec:tools": { kind: "section", label: "Ferramentas" },
  "tools.kicker": { kind: "text", label: "Eyebrow" },
  "tools.title": { kind: "text", label: "Título" },
  "tools.card0.title": { kind: "text", label: "Card 1 — título" },
  "tools.card0.desc": { kind: "text", label: "Card 1 — texto" },
  "tools.card1.title": { kind: "text", label: "Card 2 — título" },
  "tools.card1.desc": { kind: "text", label: "Card 2 — texto" },
  "tools.card2.title": { kind: "text", label: "Card 3 — título" },
  "tools.card2.desc": { kind: "text", label: "Card 3 — texto" },
  "tools.card3.title": { kind: "text", label: "Card 4 — título" },
  "tools.card3.desc": { kind: "text", label: "Card 4 — texto" },
  "tools.note": { kind: "text", label: "Nota" },

  "sec:pricing": { kind: "section", label: "Planos/preços" },
  "pricing.eyebrow": { kind: "text", label: "Eyebrow (sem preços)" },
  "pricing.titleA": { kind: "text", label: "Título (sem preços)" },
  "pricing.titleB": { kind: "text", label: "Título — destaque (sem preços)" },
  "pricing.sub": { kind: "text", label: "Subtítulo (sem preços)" },
  "pricing.cta": { kind: "text", label: "Botão (sem preços)" },
  "pricing.note": { kind: "text", label: "Nota (sem preços)" },

  "sec:faq": { kind: "section", label: "Perguntas frequentes" },
  "faq.eyebrow": { kind: "text", label: "Eyebrow" },
  "faq.titleA": { kind: "text", label: "Título — linha 1" },
  "faq.titleB": { kind: "text", label: "Título — linha 2" },
  "faq.p": { kind: "text", label: "Descrição" },
  "faq.q0": { kind: "text", label: "Pergunta 1" },
  "faq.a0": { kind: "text", label: "Resposta 1" },
  "faq.q1": { kind: "text", label: "Pergunta 2" },
  "faq.a1": { kind: "text", label: "Resposta 2" },
  "faq.q2": { kind: "text", label: "Pergunta 3" },
  "faq.a2": { kind: "text", label: "Resposta 3" },
  "faq.q3": { kind: "text", label: "Pergunta 4" },
  "faq.a3": { kind: "text", label: "Resposta 4" },
  "faq.q4": { kind: "text", label: "Pergunta 5" },
  "faq.a4": { kind: "text", label: "Resposta 5" },
  "faq.q5": { kind: "text", label: "Pergunta 6" },
  "faq.a5": { kind: "text", label: "Resposta 6" },

  "sec:final": { kind: "section", label: "CTA final" },
  "final.eyebrow": { kind: "text", label: "Eyebrow" },
  "final.title": { kind: "text", label: "Título" },
  "final.accent": { kind: "text", label: "Título — destaque" },
  "final.desc": { kind: "text", label: "Descrição" },
  "final.b0": { kind: "text", label: "Benefício 1" },
  "final.b1": { kind: "text", label: "Benefício 2" },
  "final.cta": { kind: "text", label: "Botão (sem preços)" },
  "final.speed": { kind: "text", label: "Selo de velocidade" },
  "final.note": { kind: "text", label: "Nota final" },
  "final.wordmark": { kind: "text", label: "Marca d'água" },

  "sec:footer": { kind: "section", label: "Rodapé" },
  "foot.slogan1": { kind: "text", label: "Slogan — linha 1" },
  "foot.slogan2": { kind: "text", label: "Slogan — linha 2" },
  "foot.how": { kind: "text", label: "Link: como funciona" },
  "foot.plans": { kind: "text", label: "Link: planos" },
  "foot.demo": { kind: "text", label: "Link: demo" },
  "foot.terms": { kind: "text", label: "Link: termos" },
  "foot.privacy": { kind: "text", label: "Link: privacidade" },
  "foot.early": { kind: "text", label: "Link: cadastro" },
  "foot.copy": { kind: "text", label: "Copyright" },
  "foot.building": { kind: "text", label: "Selo de status" },

  "sec:sticky": { kind: "section", label: "CTA fixo (mobile)" },
  "sticky.cta": { kind: "text", label: "Botão fixo" },
};

export { LANDING_LANGS };
