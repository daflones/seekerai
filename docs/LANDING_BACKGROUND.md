# Ambient landing background

## GitHub research — 2026-12-05

| Reference | Technique | Fit for SeekerAI |
| --- | --- | --- |
| [React Bits Aurora / Silk](https://github.com/DavidHDev/react-bits/tree/main/src/content/Backgrounds) | Organic animated fields and fabric-like texture rendered with WebGL shaders. Current inspected components import React and local CSS. | Strong visual reference for slow, tonal movement. A full shader renderer is unnecessary for the restrained treatment selected here. |
| [Magic UI registry: Dot Pattern / Animated Grid Pattern](https://github.com/magicuidesign/magicui/blob/main/registry.json) | SVG patterns; the animated grid lists `motion`. | Useful for structure, but an obvious grid would compete with the product interfaces. |
| [godwire/react-aurora-background](https://github.com/godwire/react-aurora-background) | WebGL aurora with React as the only runtime dependency, according to the project README. | A good alternative if a more pronounced fluid aurora is requested later. |
| [imtomasebastian/dot-grid-background](https://github.com/imtomasebastian/dot-grid-background) | Canvas dot field, optional React wrapper, cursor and ripple interactions. | Good for a more technical visual direction. Extra cursor effects are unnecessary alongside the card spotlight already present. |

React Bits' current license is [MIT plus Commons Clause](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md), not unrestricted MIT. No source from these projects was copied. This implementation uses original CSS and existing React/Lucide dependencies; it adds no package or external runtime service.

## Selected treatment

- A violet wash with a quieter cyan accent, drifting over 36 seconds.
- Three thin elliptical contour lines rotating over 85 seconds.
- Static monochrome SVG grain, with lower opacity in the light theme and on mobile. The grain does not flash or regenerate per frame.
- One viewport-sized sticky decorative field within an absolutely positioned background, behind the landing content. Existing panel/card surfaces remain opaque. Section whitespace carries the atmosphere without replacing the site examples, copy, admin configuration or hover effects.
- The root opts in with `data-landing-ambient`; the admin landing builder stays unchanged.

## Runtime and requested motion behavior

The decorative layers have `aria-hidden` and cannot receive pointer events. At the user's explicit request, the background remains animated, without a pause control or a reduced-motion static variant. There is no background preference stored in browser storage.

Forced colors and print remove the decoration. Work suspends while the document is hidden or the main landing leaves the viewport. No JavaScript animation frame loop, canvas, WebGL context, video, network-loaded texture, scroll handler or pointer handler is used by this background.

Backend, checkout, pricing/catalog reads and API routes are unchanged.

## Verification

- TypeScript, changed-file ESLint, 16 landing regression tests and production build passed.
- Browser review of 48 combinations: six languages, light/dark and 320/390/768/1024 px iframe widths; no horizontal overflow and one background per landing.
- Confirmed animation running, absence of pause controls and the composition in both themes and mobile.
- Local review uses the actual landing client components with the existing read-only published-plan snapshot. It performs no payments or paid generations.

Deployment is the normal frontend build through EasyPanel. No database, Edge Function or package installation is required.

## Mobile containment correction

The period selector previously shrank the flex buttons but left labels and discount badges on the same line. On small screens, translated names could overlap adjacent options even though the page itself had no horizontal scrollbar.

The period labels and offers now have separate wrappers. Below 760 px, the selector uses three equal grid columns, with the 10%/20% badges below the names. Longer names wrap within their own button. Shared mobile safeguards also constrain CTA text, niche choices, copilot prompts, journey labels/times and source chips.

Browser validation covered 48 combinations of language/theme/width, checking each control's scroll width and child bounds, plus 84 mobile period/journey/niche/copilot selections across all six languages. The existing landing browser regression script now checks component bounds, in addition to document overflow. That full Next/Playwright script was not run in this environment; equivalent component checks used the available browser against the source-based local review.
