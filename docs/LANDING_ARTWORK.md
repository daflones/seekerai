# Landing demonstration artwork

Generated with ChatGPT's built-in image-generation tool, at the user's request. These are fictional advertising campaigns, not customer testimonials or screenshots of in-app generation. No paid application APIs were called.

## Assets

- `apps/web/public/images/landing/post-brasa-burger.webp` — restaurant campaign.
- `apps/web/public/images/landing/post-horizonte-barbearia.webp` — barbershop campaign.
- `apps/web/public/images/landing/post-essenza-clinica.webp` — skincare clinic campaign.

Each original generated PNG was visually reviewed and converted to an 800 px wide WebP for the landing. The three WebPs total approximately 322 KiB. Images load lazily, have intrinsic dimensions and can be enlarged with a native accessible dialog (Escape, close button and backdrop). Native dialog restores focus to its trigger. No dependency or environment variable was added.

The creation card now embeds the published **Dona Fulô | BH** restaurant (`dona-fulo-bh-belo-horizonte`), independently of the locale-filtered niche gallery. The iframe scales a 1200 px desktop viewport with ResizeObserver. Its native scrolling and keyboard access are enabled; the separate open button covers only its own bottom-right area. The curated React-template frame retains scripts and origin so Next.js styles, media and interactions load normally. The translated route explicitly rejects customer-authored/custom HTML and other template types before rendering; other site frames retain the previous sandbox. No top-navigation, popups or form permissions are granted.

`?preview_lang=pt|en|es|fr|de|it` changes only the rendering of that curated restaurant. The original published URL remains unchanged. The read-only dictionary translates the existing headings, menu, descriptions, FAQ, review text and relative dates, weekdays and UI labels; names, original media, contacts, review authors/ratings, times and figures remain intact. Translated reviews carry a visible translation note. Preview URLs use noindex/nofollow and canonicalize to the original published page. Existing publication and subscription gates still apply. Unknown/new strings are kept intact until translated; no database writes, runtime translation service, dependency or environment variable is introduced.

The contact and CRM examples use the same business name. The CRM separates the copilot closing suggestion, a simulated client acceptance of R$ 1,490, and the proposal-won record. Localized notes clearly identify these messages/amounts as simulations and the generated campaign brands as fictional. The hero site selection, animated structure and existing niche/mobile views remain unchanged. At the user’s subsequent request, wording now describes complete websites that can be shared rather than previews or demo versions.

## Language variants

The three campaign images now follow all six languages in the landing selector: Portuguese, English, Spanish, French, German and Italian. Portuguese remains at the original paths above; the other five sets use `/images/landing/{en,es,fr,de,it}/` with the same filenames. Both thumbnail and enlarged artwork use the selected locale. The regional Portuguese and English selector options share their respective language artwork. All 18 WebPs are 800 px wide and lazy-loaded. Exact localization prompts and final repository paths are recorded in `docs/landing-artwork-localization.json`.

The original `LandingHeroVisual` implementation and `heroMessage` were compared with the parent of the first landing refinement commit and are unchanged. The demo now uses that actual component with the current published hero selection. Published projects were inspected on 2026-12-02 (America/Sao_Paulo):

- https://seekerai.digital/site/dona-fulo-bh-belo-horizonte (also checked 2026-12-03)
- https://seekerai.digital/site/vera-robalo-barbearia-sao-paulo-3
- https://seekerai.digital/site/savatore-burger-itaim-paulista-sao-paulo

## Prompt set

### Restaurant

Use case: ads-marketing. Create one finished, professional Brazilian Instagram feed advertising artwork, portrait 4:5 composition, flat edge-to-edge image, no phone mockup, no surrounding UI. Fictional artisan burger restaurant BRASA BURGER. Agency quality editorial food campaign: immense delicious double smash burger with melted cheddar, toasted brioche and glossy sauce in the lower two thirds, premium studio food photography, burnt orange and warm cream brand palette, charcoal shadows, subtle print grain, abstract curved orange shapes and small tasteful starburst detail. Strong deliberate typographic hierarchy, contemporary extra bold condensed headline, sophisticated spacing, tasteful composition. Exact Portuguese text only: small top brand "BRASA BURGER"; big headline "DEU FOME?"; secondary "Seu próximo favorito está na brasa."; bottom rounded CTA "PEÇA PELO DELIVERY". Make this a real ready-to-publish social post, visually distinctive and professionally art directed. No watermarks, no SeekerAI logo, no invented phone number, no extra text.

### Barbershop

Use case: ads-marketing. Create one finished professional Brazilian Instagram feed advertising artwork, portrait 4:5 composition, flat edge-to-edge image, no phone mockup, no surrounding UI. Fictional premium barbershop HORIZONTE BARBEARIA. Professional agency-designed editorial campaign, monochrome close-up profile photograph of stylish adult Brazilian man with precise modern fade haircut and trimmed beard, tasteful dramatic studio light. Dark charcoal and warm ivory identity with restrained copper accents. Layer photograph with a refined diagonal cream typography panel, thin copper rule, small typographic seal. Strong sophisticated contemporary condensed sans headline and elegant small typography, clear hierarchy and meticulous spacing. Exact Portuguese copy only: top brand "HORIZONTE" and smaller "BARBEARIA"; large headline "SEU ESTILO. SUA MARCA."; small subline "Corte, barba e cuidado nos detalhes."; bottom CTA "AGENDE SEU HORÁRIO". Actual finished compelling social media design, photo-realistic, not abstract placeholders. No watermarks, no SeekerAI logo, no phone number or extra text.

### Clinic

Use case: ads-marketing. Create one finished professional Brazilian Instagram feed advertising artwork, portrait 4:5 composition, flat edge-to-edge, no phone or surrounding UI. Fictional premium skincare clinic ESSENZA. Luxury beauty editorial advertising, clean close-up portrait of adult woman age around 30, warm natural skin with realistic pores and soft healthy luminosity, touching her cheek lightly, photographic beauty campaign lighting. Design identity warm ivory, dusty rose and deep burgundy, subtle flowing translucent satin shapes, delicate botanical shadow and generous breathing room. Highly professional typography: large elegant editorial serif headline with refined small sans serif supporting copy, meaningful hierarchy. Exact Portuguese text only: top "ESSENZA" and small "CLÍNICA ESTÉTICA"; headline "Sua pele merece esse cuidado."; short subline "Um momento para valorizar você."; bottom CTA "AGENDE SUA AVALIAÇÃO". Finished premium Instagram publication with balanced layout, tasteful gradients, no medical promises, no before/after, no watermark, no SeekerAI logo, no extra copy.

## Verification

- Production build and TypeScript passed after the multilingual changes.
- Landing/i18n regression suites: 40 passing tests; two additional route tests cover the read-only translation and rejection of custom HTML in the trusted frame.
- Changed TS/TSX files pass targeted ESLint. Global lint retains the repository's pre-existing PDF worker errors/warnings.
- Browser checks against the actual local Next application with a read-only public-site fixture: language selector updates all six image sets and the Dona Fulô URL/content; site CSS/media load; wheel scrolling inside the frame advances the restaurant page; German artwork opens in the native dialog and Escape closes it.
- Source-based inline review: all six locales switch artwork and restaurant text; post enlargement/closing works; the 390 px mobile simulation has no horizontal overflow. Its restaurant page is a local rendered copy of the actual published configuration with embedded photographs, not a screenshot. Video playback/live external actions are not included in this offline review. The application loads the actual published route.
- The full automated six-language/two-theme/five-width browser script was not run in this environment. No application deployment or database update was performed; EasyPanel remains the user's deployment path.
