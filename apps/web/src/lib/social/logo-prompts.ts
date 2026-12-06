// Prompts de restauração fiel de logotipos (Logo Engine V3).
// Centralizados aqui porque são usados tanto pelo Logo Lab (admin) quanto
// pelo fluxo de produção (remove_bg → tryRemoveBackground). NÃO ALTERAR o
// texto do Faithful V1 — é o prompt validado nos testes do laboratório.

export const PROMPT_LEGACY = `Act as a senior brand identity designer and professional logo restoration specialist.

Use the attached image as the sole visual reference.

Recover and isolate the exact original logo, preserving its complete visual identity.

This is a faithful logo restoration task, NOT a redesign.

STRICT REQUIREMENTS:
- Preserve the exact geometry, shapes, proportions and alignment.
- Preserve all typography, letterforms, spacing and symbols.
- Preserve the original colors.
- Preserve all intentional negative spaces.
- Do not add, remove, reinterpret or modernize any element.
- Remove only the unwanted background.
- Use a genuinely transparent background with an alpha channel whenever supported.
- Reproduce clean, precise, naturally antialiased contours.
- Eliminate white fringes, halos, background contamination and jagged edges.
- Preserve fine details and original stroke thickness.
- Do not introduce shadows, outlines, textures, gradients or lighting effects that are not present in the original logo.
Produce a single isolated logo, centered with generous transparent margins, suitable for professional branding applications.

The result must match the supplied logo as closely as possible, with the clean appearance of a professionally prepared vector asset.

No mockup. No presentation board. No additional text. No visible background.`;

export const PROMPT_FAITHFUL_V1 = `Act as a senior brand identity designer, expert logo restoration specialist and professional digital imaging technician.

Use the supplied reference image as the sole source of visual identity.

Your task is to faithfully isolate, recover and restore the existing logo, producing a clean professional branding asset.

This is a precise logo extraction and restoration task, NOT a logo design, redesign or creative reinterpretation task.

First, carefully analyze the original reference and visually identify the complete identity of the brand.

Identify its:

- Outer silhouette.
- Geometry.
- Symbols.
- Typography.
- Letterforms.
- Alignment.
- Proportions.
- Spacing.
- Decorative ornaments.
- Original colors.
- Intentional internal backgrounds.
- Borders.
- Filled areas.
- Negative spaces.
- Fine details.

Distinguish the unwanted external image background from all intentional internal components of the logo.

## CRITICAL FIDELITY REQUIREMENTS

Preserve the exact original identity wherever the reference provides sufficient visual information.

- Preserve the original geometry and silhouette.
- Preserve every symbol, illustration and decorative detail.
- Preserve every letter, including its exact spelling, shape, weight and spacing.
- Preserve the original typography without substituting another typeface.
- Preserve the original proportions and alignment.
- Preserve the original colors and their visual relationships.
- Preserve intentional internal backgrounds and colored fills.
- Preserve intentional negative spaces and openings.
- Preserve original stroke thickness.
- Preserve the relationship between all visual components.
- Preserve legitimate borders and outlines.
- Never create new transparent holes within solid parts of the logo.
- Never erase parts of letters, symbols or ornaments.
- Never invent missing symbols or lettering.
- Never modernize, simplify, stylize, embellish or redesign the brand.

When the source does not provide sufficient information to recover a detail accurately, do not invent a replacement.

## BACKGROUND ISOLATION

Remove exclusively the unwanted background surrounding the complete logo.

An internal colored field, emblem background, shield, badge, plate or enclosed fill may be an essential component of the original identity.

Preserve these intentional internal components.

Do not remove an internal color merely because it matches the external background.

Do not confuse intentional white outlines with unwanted white fringes.

Do not confuse legitimate dark outlines with background contamination.

Preserve all intentional color separation between the logo's visual components.

If the logo appears inside a photograph or social media publication, isolate only the actual brand identity and exclude unrelated photographs, promotional messages, addresses, phone numbers and decorative elements that do not belong to the logo.

## PROFESSIONAL EDGE QUALITY

Produce exceptionally clean, precise and naturally antialiased contours.

The edges must have the quality of a professionally prepared branding asset.

- No unwanted white fringes.
- No dark halos.
- No colored background contamination.
- No jagged edges.
- No unwanted outlines.
- No residual background pixels.
- No unnecessary blur.
- No artificial sharpness.
- No damaged typography.
- No missing ornaments.
- No unintended transparency inside solid elements.
- No distorted geometry.

Preserve fine details and smooth curves without reducing the original stroke thickness.

Remove compression artifacts only when doing so does not alter the original identity.

## COLOR AND MATERIAL

Maintain the original colors.

Do not introduce gradients, highlights, shadows, textures, metallic effects or lighting that were not present in the reference.

The result should be a clean digital logo asset, not a photographed object.

## OUTPUT REQUIREMENTS

Produce ONE isolated logo in its original colors.

Center the logo with a small, even transparent safety margin.

Preserve its original aspect ratio.

Do not stretch, rotate or rearrange the composition.

Use genuine transparent alpha when the model supports it.

Do not simulate transparency with a checkerboard pattern.

If genuine transparency is unavailable, use the exact uniform background color supplied separately in the technical output instructions.

That background color must appear exclusively outside the logo.

Do not generate white and black variants in the same image.

No mockup.

No presentation board.

No additional text.

No unnecessary effects.

No redesign.

The final result must match the supplied brand identity as faithfully as possible and have the clean appearance of a professionally prepared logo asset suitable for websites, social media, print and branding applications.`;

export const PRESETS = [
  { id: "faithful-v1", nome: "Faithful Logo Restoration V1", prompt: PROMPT_FAITHFUL_V1 },
  { id: "restauracao-v0", nome: "Prompt generativo anterior (v0)", prompt: PROMPT_LEGACY },
  { id: "custom", nome: "Personalizado (admin)", prompt: null },
] as const;

export type PresetId = (typeof PRESETS)[number]["id"];

/** Instruções técnicas por capacidade real do modelo (§6 do spec V3):
 * alpha nativo pedido quando suportado; caso contrário fundo sólido
 * controlado cuja cor vai pro manifesto e orienta a remoção determinística. */
export function techInstructions(opts: { nativoAlpha?: boolean; bgHex?: string }): string {
  if (opts.nativoAlpha !== false) {
    return "TECHNICAL OUTPUT INSTRUCTIONS: Produce a PNG with a genuine transparent alpha channel. Every pixel outside the logo must be fully transparent (alpha = 0).";
  }
  const bg = opts.bgHex ?? "#2ee6a8";
  return `TECHNICAL OUTPUT INSTRUCTIONS: Genuine transparency is unavailable. Place the isolated logo on a flat, uniform, solid background of exactly ${bg} covering the entire canvas outside the logo. The background must be one single flat color — no gradients, no shadows, no vignettes, no textures. That color must appear exclusively outside the logo.`;
}
