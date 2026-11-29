// Famílias tipográficas disponíveis no Social Studio — mesma allowlist
// usada pelo loader TTF do render (server) e pelo editor (client).

export const ART_FONTS = [
  "Montserrat", "Poppins", "Inter", "Oswald", "Anton", "Bebas Neue",
  "Playfair Display", "Lora", "Merriweather", "DM Sans", "Sora",
  "Outfit", "Nunito", "Raleway", "Roboto Condensed", "Archivo",
] as const;

export type ArtFont = (typeof ART_FONTS)[number];
