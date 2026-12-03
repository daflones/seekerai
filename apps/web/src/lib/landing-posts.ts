import type { Lang } from "@/lib/i18n/shared";

export const landingPosts = [
  { name: "Brasa Burger", file: "post-brasa-burger.webp" },
  { name: "Horizonte", file: "post-horizonte-barbearia.webp" },
  { name: "Essenza", file: "post-essenza-clinica.webp" },
] as const;

export function landingPostSrc(lang: Lang, file: typeof landingPosts[number]["file"]) {
  return `/images/landing/${lang === "pt" ? "" : `${lang}/`}${file}`;
}
