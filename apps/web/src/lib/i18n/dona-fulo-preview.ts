import type { SiteConfig } from "@/lib/sites";
import type { Lang } from "./shared";
import translations from "./dona-fulo-copy.json";

const copies: Record<string, Partial<Record<Lang, string>>> = translations;

function reviewDate(text: string, lang: Lang) {
  const clean = text.replace(/^editado\s+/i, "");
  const match = /^(\d+|um|uma)\s+(segundos?|minutos?|horas?|dias?|semanas?|mês|meses|anos?)\s+atrás$/i.exec(clean);
  if (!match) return copies[text]?.[lang] ?? text;
  const count = /^(um|uma)$/i.test(match[1]) ? 1 : Number(match[1]);
  const unit = match[2].toLowerCase();
  const units: Record<string, Intl.RelativeTimeFormatUnit> = { segundo: "second", minuto: "minute", hora: "hour", dia: "day", semana: "week", mês: "month", mese: "month", ano: "year" };
  return new Intl.RelativeTimeFormat(lang, { numeric: "always" }).format(-count, units[unit] ?? units[unit.replace(/s$/, "")] ?? "day");
}

/** Read-only rendering copy for the curated landing preview. Never persisted. */
export function localizeDonaFuloPreview(config: SiteConfig, lang: Lang): SiteConfig {
  if (lang === "pt") return config;
  function translate(value: unknown, key = ""): unknown {
    if (typeof value === "string") return key === "quando" ? reviewDate(value, lang) : copies[value]?.[lang] ?? value;
    if (Array.isArray(value)) return value.map(item => translate(item));
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, translate(v, k)]));
    return value;
  }
  return { ...translate(config) as SiteConfig, lang };
}
