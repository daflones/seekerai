import { z } from "zod";
import type { IntlPrices, Lang } from "@/lib/i18n/shared";

export const planSlug = z.enum(["gratis", "essencial", "pro", "king"]);

const intlPrice = z.number().int().min(1).max(10_000_000);
export const intlPricesSchema = z.object({
  usd: intlPrice.optional(),
  eur: intlPrice.optional(),
  gbp: intlPrice.optional(),
}).strict();

/** Lê o jsonb do banco — chaves inválidas são descartadas. */
export function parseIntlPrices(value: unknown): IntlPrices {
  const parsed = intlPricesSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : {};
}

export function marketingTextAllowed(text: string): boolean {
  const withoutCard = text.replace(/cart[aã]o de cr[eé]dito/gi, "");
  if (/\bcr[eé]ditos?\b/i.test(withoutCard)) return false;
  return !/ilimitad[oa]s?/i.test(text) || /portf[oó]lio|trabalhos/i.test(text);
}
const text = (min: number, max: number) => z.string().trim().min(min).max(max)
  .refine(marketingTextAllowed, "Não publique créditos nem uso ilimitado de ações pagas na landing.");

export const featureSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  text: text(1, 140),
  highlight: z.boolean(),
  visible: z.boolean(),
  icon: z.enum(["check", "bot", "sparkles", "globe"]),
}).strict();

export const cardContentSchema = z.object({
  badge: text(0, 40),
  description: text(1, 180),
  cta: text(1, 50),
  theme: z.enum(["cream", "teal", "violet", "gold"]),
  buttonStyle: z.enum(["solid", "light", "outline"]),
  features: z.array(featureSchema).min(1).max(12)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Os recursos precisam de identificadores únicos.")
    .refine((items) => items.some((item) => item.visible), "Mostre pelo menos um benefício."),
}).strict();

/** Versões localizadas do card — chaves são os idiomas ≠ pt;
 * o valor é o CardContent completo daquele idioma. */
export const cardI18nSchema = z.object({
  en: cardContentSchema.optional(),
  es: cardContentSchema.optional(),
  fr: cardContentSchema.optional(),
  de: cardContentSchema.optional(),
  it: cardContentSchema.optional(),
}).strict();
export type CardI18n = Partial<Record<"en" | "es" | "fr" | "de" | "it", CardContent>>;

export function parseCardI18n(value: unknown): CardI18n {
  const parsed = cardI18nSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : {};
}

export const planEditSchema = z.object({
  id: z.string().uuid(),
  name: text(1, 60),
  priceCents: z.number().int().min(0).max(10_000_000),
  order: z.number().int().min(0).max(99),
  featured: z.boolean(),
  visible: z.boolean(),
  revision: z.number().int().nonnegative(),
  reason: z.string().trim().min(5).max(300),
  content: cardContentSchema,
  i18n: cardI18nSchema,
  intlPrices: intlPricesSchema,
}).strict();

export type CardContent = z.infer<typeof cardContentSchema>;
export type PlanEdit = z.infer<typeof planEditSchema>;
export type PlanCard = {
  id: string | null;
  slug: z.infer<typeof planSlug>;
  name: string;
  priceCents: number;
  order: number;
  featured: boolean;
  visible: boolean;
  revision: number;
  content: CardContent;
  i18n?: CardI18n;
  intlPrices: IntlPrices;
};

/** Conteúdo do card no idioma pedido — versão editada do admin quando
 * existe, senão o PT canônico (a camada de exibição ainda passa pelo
 * dicionário planText como fallback de tradução). */
export function contentFor(plan: PlanCard, lang: Lang): CardContent {
  return lang === "pt" ? plan.content : (plan.i18n?.[lang as keyof CardI18n] ?? plan.content);
}
export type PlanSource = "database" | "preview" | "unavailable";

export function formatPlanPrice(cents: number): string {
  const d = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(cents / 100);
}
