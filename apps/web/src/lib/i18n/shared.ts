// Tipos e constantes de i18n seguros para componentes cliente (sem next/headers).

export type Lang = "pt" | "en" | "es" | "fr" | "de" | "it";
export type Currency = "brl" | "usd" | "eur" | "gbp";
/** Moedas internacionais com preço próprio por plano (centavos). */
export type IntlCurrency = Exclude<Currency, "brl">;
export type IntlPrices = Partial<Record<IntlCurrency, number>>;

export interface Locale {
  lang: Lang;
  currency: Currency;
  region: string;
  isBrazil: boolean;
}

export const LOCALE_COOKIE = "sk_locale";
export const THEME_COOKIE = "sk_theme";
export type Theme = "dark" | "light";

const EUR_REGIONS = new Set([
  "PT", "IE", "ES", "FR", "DE", "IT", "NL", "BE", "AT", "FI", "GR",
  "LU", "SI", "SK", "EE", "LV", "LT", "CY", "MT", "HR", "AD", "MC",
  "SM", "VA", "ME", "XK", "CH", "NO", "DK", "SE", "IS", "PL", "CZ", "HU",
  "RO", "BG", "AL", "RS", "BA", "MK", "UA", "MD", "LI", "GI", "FO", "GL",
  "AX", "SJ", "GP", "MQ", "RE", "YT", "GF", "PM", "BL",
  "MF", "NC", "PF", "WF", "TF", "EA", "IC", "AC", "TA",
]);

// Reino Unido e dependências da coroa — moeda própria (libra).
const GBP_REGIONS = new Set(["GB", "GG", "IM", "JE"]);

const SUPPORTED = new Set<Lang>(["pt", "en", "es", "fr", "de", "it"]);

function normLang(tag: string): Lang {
  const l = tag.toLowerCase().split("-")[0] ?? "";
  return (SUPPORTED.has(l as Lang) ? l : "en") as Lang;
}

export function currencyForRegion(region: string): Currency {
  const r = region.toUpperCase();
  if (r === "BR") return "brl";
  if (GBP_REGIONS.has(r)) return "gbp";
  if (EUR_REGIONS.has(r)) return "eur";
  return "usd";
}

export function parseLocaleTag(tag: string): Locale {
  const parts = tag.trim().split(/[-_]/);
  const lang = normLang(parts[0] ?? "pt");
  const region = (parts[1] ?? (lang === "pt" ? "BR" : lang === "es" ? "MX" : "US")).toUpperCase();
  return { lang, region, currency: currencyForRegion(region), isBrazil: region === "BR" };
}

// Fallback de preços internacionais (centavos) — o valor de verdade vem de
// plans.intl_prices (editável no admin); estes só valem pra prévia/seed.
export const INTL_PRICES: Record<string, number> = {
  essencial: 500,
  pro: 1500,
  king: 2500,
};
/** Preço mensal do plano na moeda — admin-configurado, com fallback. */
export function planIntlCents(
  plan: { slug: string; intlPrices?: IntlPrices | null },
  currency: Currency,
): number | undefined {
  if (currency === "brl") return undefined;
  const configured = plan.intlPrices?.[currency];
  if (typeof configured === "number" && configured > 0) return configured;
  if (currency === "usd" || currency === "eur") return INTL_PRICES[plan.slug];
  if (currency === "gbp") {
    const usd = INTL_PRICES[plan.slug];
    return usd ? Math.round(usd * 0.8) : undefined;
  }
  return undefined;
}
// Pacotes avulsos de créditos — o valor de verdade vem de
// app_settings.credit_packs (editável no admin); estes são o fallback.
export interface CreditPack { id: string; credits: number; brlCents: number; intlCents: number }
export const CREDIT_PACKS: CreditPack[] = [
  { id: "pack50", credits: 50, brlCents: 997, intlCents: 199 },
  { id: "pack150", credits: 150, brlCents: 1797, intlCents: 399 },
  { id: "pack250", credits: 250, brlCents: 2797, intlCents: 599 },
];

// Parse seguro do setting JSONB — ignora entradas malformadas.
export function parseCreditPacks(value: unknown): CreditPack[] {
  if (!Array.isArray(value)) return [];
  return value.filter((p): p is CreditPack =>
    Boolean(p && typeof p === "object"
      && typeof (p as CreditPack).id === "string" && (p as CreditPack).id.length >= 2
      && Number.isFinite((p as CreditPack).credits) && (p as CreditPack).credits >= 1
      && Number.isFinite((p as CreditPack).brlCents) && (p as CreditPack).brlCents >= 100
      && Number.isFinite((p as CreditPack).intlCents) && (p as CreditPack).intlCents >= 50),
  );
}

export function formatMoney(cents: number, currency: Currency, lang: Lang = "pt"): string {
  const locale = { pt: "pt-BR", en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT" }[lang];
  return (cents / 100).toLocaleString(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    ...fractionDigits(cents),
  });
}

/** Valor redondo (39, 49, 10) aparece sem centavos; com centavos (11,95)
 *  sempre com 2 casas. */
export function fractionDigits(cents: number) {
  const d = cents % 100 === 0 ? 0 : 2;
  return { minimumFractionDigits: d, maximumFractionDigits: d };
}

export const CUR_SYMBOL: Record<Currency, string> = { brl: "R$", usd: "US$", eur: "€", gbp: "£" };

/** Só os dígitos no locale (sem símbolo) — o preço grande dos cards
 *  usa <span> pro símbolo pequeno ao lado, igual ao "R$". */
export function formatMoneyNumber(cents: number, lang: Lang = "pt"): string {
  const locale = { pt: "pt-BR", en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT" }[lang];
  return (cents / 100).toLocaleString(locale, fractionDigits(cents));
}

export const LANG_NAMES: Record<Lang, string> = {
  pt: "Português",
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  it: "Italiano",
};

/** BCP-47 tag para formatação de datas por idioma. */
export function dateTag(lang: Lang): string {
  return { pt: "pt-BR", en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT" }[lang];
}
