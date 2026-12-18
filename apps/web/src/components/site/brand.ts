// Brand Kit → tema do site: fontes do Google Fonts + raio dos cards.
// As famílias vêm de leads.dados.brandKit (gerado no gen-service) —
// este mapa sabe o eixo de peso de cada uma pro link css2 não falhar.

// Eixo de peso no formato css2 ("" = família de peso único, family=X).
const GF_SPEC: Record<string, string> = {
  // Display — peso único primeiro.
  "Bebas Neue": "", "Anton": "", "Archivo Black": "", "Six Caps": "", "Staatliches": "",
  "Marcellus": "", "Italiana": "", "Abril Fatface": "", "Alfa Slab One": "", "Righteous": "",
  "Krona One": "", "DM Serif Display": "", "Bricolage Grotesque": ":wght@200..800",
  "Oswald": ":wght@200..700", "Barlow Condensed": ":wght@300..700", "Teko": ":wght@300..700",
  "Cormorant Garamond": ":ital,wght@0,300..700;1,300..700", "Playfair Display": ":ital,wght@0,400..900;1,400..900",
  "Bodoni Moda": ":wght@400..900", "Zilla Slab": ":wght@300..700", "Bitter": ":wght@100..900",
  "Lora": ":ital,wght@0,400..700;1,400..700", "Cinzel": ":wght@400..900",
  "Space Grotesk": ":wght@300..700", "Syne": ":wght@400..800", "Unbounded": ":wght@200..900",
  "Montserrat": ":wght@100..900", "Raleway": ":wght@100..900", "Josefin Sans": ":wght@100..700",
  "League Spartan": ":wght@100..900", "Poppins": ":wght@100..900", "Urbanist": ":wght@100..900",
  "Kanit": ":wght@100..900",
  // Direções de arte (art-direction.ts) — display/script com itálico real.
  "Prata": "", "Archivo": ":wght@300..900", "Barlow": ":wght@300;500;700;800;900",
  "Roboto Condensed": ":wght@300..900", "Fraunces": ":ital,wght@0,300..900;1,300..900",
  "EB Garamond": ":ital,wght@0,400..800;1,400..800", "Fredoka": ":wght@300..700",
  "Nunito": ":wght@300..900", "Amatic SC": ":wght@400;700",
  "Dancing Script": ":wght@400..700", "Pacifico": "", "Caveat": ":wght@400..700",
  "Great Vibes": "", "Kaushan Script": "",
  // Body — variáveis, faixa larga.
  "Manrope": ":wght@200..800", "Inter": ":wght@100..900", "DM Sans": ":wght@100..900",
  "Work Sans": ":wght@100..900", "Nunito Sans": ":wght@100..900", "Source Sans 3": ":wght@200..900",
  "Karla": ":wght@200..800", "Jost": ":wght@100..900", "Outfit": ":wght@100..900",
  "Public Sans": ":wght@100..900", "IBM Plex Sans": ":wght@100..900", "Lato": ":wght@400;700;900",
  "Open Sans": ":wght@300..800", "Rubik": ":wght@300..900", "Mulish": ":wght@200..900",
  "Hanken Grotesk": ":wght@100..900", "Figtree": ":wght@300..900", "Plus Jakarta Sans": ":wght@200..800",
  "Instrument Sans": ":wght@400..700",
};

const SERIFS = new Set([
  "Cormorant Garamond", "Playfair Display", "DM Serif Display", "Marcellus", "Cinzel",
  "Italiana", "Bodoni Moda", "Abril Fatface", "Zilla Slab", "Bitter", "Lora",
  "Prata", "Fraunces", "EB Garamond",
]);
const SCRIPTS = new Set(["Dancing Script", "Pacifico", "Caveat", "Great Vibes", "Kaushan Script"]);

/** Raio físico do kit — sharp/soft/round → --*-radius do tema. */
export function brandRadius(radius: string | null | undefined): string | null {
  if (radius === "sharp") return "8px";
  if (radius === "round") return "32px";
  return null; // "soft" = raio padrão do tema
}

/** Valor de font-family com fallback por categoria (serif/sans). */
export function brandFontFamily(name: string | null | undefined): string | null {
  const f = (name ?? "").trim();
  if (!f || !(f in GF_SPEC)) return null;
  return `"${f}", ${SERIFS.has(f) ? "Georgia, serif" : SCRIPTS.has(f) ? "cursive" : "system-ui, sans-serif"}`;
}

/** <link> do Google Fonts com os eixos certos por família — null sem kit. */
export function brandFontsHref(fontes: { display?: string; body?: string; script?: string } | null | undefined): string | null {
  const fams = [...new Set([fontes?.display, fontes?.body, fontes?.script]
    .map((f) => (f ?? "").trim())
    .filter((f) => f in GF_SPEC))]
    .map((f) => `family=${f.replace(/ /g, "+")}${GF_SPEC[f]}`);
  return fams.length ? `https://fonts.googleapis.com/css2?${fams.join("&")}&display=swap` : null;
}
