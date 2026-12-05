# Landing hover interactions

The landing now uses a violet cursor spotlight and a light border on pricing,
bento, journey, copilot and custom cards. Pricing/bento cards lift slightly;
buttons, billing/niche/journey selectors, copilot prompts and FAQ summaries
receive consistent hover and keyboard focus feedback. Active selector colors,
all admin content, links and payment parameters are preserved.

## GitHub research (2026-12-05)

- [Magic UI registry: Magic Card, Shine Border, Shimmer Button](https://github.com/magicuidesign/magicui/blob/main/registry.json): cursor spotlight, border illumination and button light treatments. The registry lists `motion` for Magic Card. Continuous border/shimmer animations were unnecessary for this landing.
- [React Bits Spotlight Card](https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/SpotlightCard/SpotlightCard.jsx): pointer-based radial light and distinct light/dark palettes. [Current license](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md) is MIT plus Commons Clause, not unrestricted MIT.

These are visual references. The new implementation is original CSS plus a
small React effect, with no third-party code copied and no new dependencies.
It uses the existing theme variables rather than importing another design system.

## Implementation boundaries

- `landing-hover.css` is imported by the public landing only; all rules opt into `.landing-v2[data-landing-hover]`; the admin builder does not opt in.
- A single delegated passive pointer listener schedules at most one animation frame. It updates CSS variables on the active card without React state or an ambient animation loop.
- Pointer tracking stops on exit, scroll, blur, pointer cancellation, media-query change and unmount. Detached animated journey panels are handled safely.
- Decorative pseudo-elements cannot intercept clicks, focus, iframe interaction or scrolling. No card tilt is applied to embedded sites.
- Hover is limited to fine pointers. Reduced motion disables tracking, movement and decorative light; keyboard focus and static color feedback remain. Forced colors disables the decorative light.
- No backend, checkout, API, catalog, localization, site examples or data changes. Disabled in the admin landing builder so drag/edit coordinates remain stable.

## Validation

Run the landing regression tests listed in AGENTS.md, TypeScript, changed-file
ESLint, production build, and browser review of spotlight movement, selector
links, journey/niche/copilot controls, FAQ, both themes and responsive widths.
No external payment or generation request is needed for hover verification.

Browser review: 48 combinations (six languages × two themes × 320/390/768/1024 px frames) without horizontal overflow. All eleven journey/niche/copilot selections, FAQ expansion and annual/card CTA parameters verified. The review uses actual source components with a read-only snapshot of published plan content; it does not contact production APIs. TypeScript, changed-file ESLint, 16 landing regression tests and the production build passed.
