import type { SiteConfig } from "@/lib/sites";
import type { Lang } from "./shared";
import translations from "./art-naty-copy.json";

const copies: Record<string, Partial<Record<Lang, string>>> = translations;

// Translate only the curated copy in the landing frame. Keep names, reviews,
// media, opening times and the public site's booking information intact.
export function localizeArtNaty(config: SiteConfig, lang: Lang): SiteConfig {
  if (lang === "pt") return config;
  const weekday = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" });
  const days = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"];
  function translate(value: unknown): unknown {
    if (typeof value === "string") {
      const day = days.indexOf(value);
      return day >= 0 ? weekday.format(new Date(Date.UTC(2024, 0, day + 1))) : copies[value]?.[lang] ?? value;
    }
    if (Array.isArray(value)) return value.map(translate);
    if (value && typeof value === "object") return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, translate(item)])
    );
    return value;
  }
  const localized = { ...config, lang };
  for (const field of ["seo", "vocab", "tagline", "historia", "servicos", "diferenciais", "horariosLabel", "faq"] as const) {
    if (config[field]) Object.assign(localized, { [field]: translate(config[field]) });
  }
  return localized;
}
