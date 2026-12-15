import type { Lang } from "@/lib/i18n/shared";

export const ART_NATY_SLUG = "art-naty-tattoo-studio-rio-de-janeiro";
export const DONA_FULO_SLUG = "dona-fulo-bh-belo-horizonte";
export const PREVIEW_LANGS: readonly Lang[] = ["pt", "en", "es", "fr", "de", "it"];

export function previewLang(value: unknown): Lang | null {
  return typeof value === "string" && PREVIEW_LANGS.includes(value as Lang) ? value as Lang : null;
}

export function landingFeatureHref(slug: string, lang: Lang) {
  return `/site/${slug}${slug === DONA_FULO_SLUG || slug === ART_NATY_SLUG ? `?preview_lang=${lang}` : ""}`;
}
