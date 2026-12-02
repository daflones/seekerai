// Famílias tipográficas disponíveis no Social Studio — a allowlist é
// derivada do catálogo curado (typography-catalog.ts), mesma lista usada
// pelo loader TTF do render (server) e pelo editor (client).
// "General Sans" (Fontshare) segue fora — o loader só baixa Google Fonts.

import { CATALOG_FONT_NAMES } from "./typography-catalog";

export const ART_FONTS = CATALOG_FONT_NAMES;

export type ArtFont = string;
