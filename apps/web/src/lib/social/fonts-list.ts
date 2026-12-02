// Famílias tipográficas disponíveis no Social Studio — mesma allowlist
// usada pelo loader TTF do render (server) e pelo editor (client).

export const ART_FONTS = [
  // editorial / sofisticado
  "Cormorant Garamond", "Bodoni Moda", "DM Serif Display",
  "Libre Caslon Display",
  "Playfair Display", "Libre Baskerville", "Lora", "Merriweather",
  // contemporâneo / tecnológico
  "Manrope", "Space Grotesk", "Plus Jakarta Sans", "Sora", "Outfit",
  "Inter", "DM Sans", "Urbanist", "Figtree",
  // comercial / expressivo
  "Archivo", "Barlow", "Oswald", "Anton", "Bebas Neue",
  "Roboto Condensed", "Montserrat", "Poppins", "Nunito", "Raleway",
  // institucional
  "Work Sans", "IBM Plex Sans", "Source Sans 3",
  // nota: "General Sans" (Fontshare) fica fora — fora do Google Fonts,
  // o loader TTF só baixa do Google Fonts.
] as const;

export type ArtFont = (typeof ART_FONTS)[number];
