# Landing demonstration artwork

Generated with ChatGPT's built-in image-generation tool, at the user's request. These are fictional advertising campaigns, not customer testimonials or screenshots of in-app generation. No paid application APIs were called.

## Assets

- `apps/web/public/images/landing/post-brasa-burger.webp` — restaurant campaign.
- `apps/web/public/images/landing/post-horizonte-barbearia.webp` — barbershop campaign.
- `apps/web/public/images/landing/post-essenza-clinica.webp` — skincare clinic campaign.

Each original generated PNG was visually reviewed and converted to an 800 px wide WebP for the landing. The three WebPs total approximately 322 KiB. Images load lazily, have intrinsic dimensions and can be enlarged with a native accessible dialog (Escape, close button and backdrop). Native dialog restores focus to its trigger. No dependency or environment variable was added.

The creation card embeds an actual published site selected from the existing clinic curation, falling back to the existing public showcase. Its desktop viewport scales with ResizeObserver and links to the published project. No database setting or hero curation is changed. The contact and CRM cards use the same business name and a link to the published contact section. The CRM explicitly separates a copilot closing suggestion, a simulated client acceptance of R$ 1,490, and the proposal-won CRM record. A clear disclaimer states that the negotiation is simulated and does not represent a commercial relationship with the real business. A visible localized note identifies brands, messages, values and AI-created artwork as illustrative. Interface copy is localized in all six landing languages; campaign lettering intentionally remains Portuguese and is identified as such.

The original `LandingHeroVisual` implementation and `heroMessage` were compared with the parent of the first landing refinement commit and are unchanged. The demo now uses that actual component with the current published hero selection. Published projects were inspected on 2026-12-02 (America/Sao_Paulo):

- https://seekerai.digital/site/rio-prime-clinc-clinica-de-estetica-dermatologia-endocrin-9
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

- Production build passed.
- 16 existing landing regression tests passed.
- Changed TSX/TS files passed ESLint.
- Interactive source-based demonstration checked in the browser: three loaded campaign images, enlargement and closing, a 390 px mobile simulation without horizontal overflow, full-page navigation and annual pricing interaction.
- The in-conversation demonstration embeds smaller WebPs and displays enlarged posts inline to fit the host's auto-sized frame; the application uses the native modal dialog. Published-site previews in the inline review are actual browser captures; the application loads the live published sites. The PT review uses Rio Prime Clinic, the existing Vera Robalo barbershop preview, and the original SAVATORE BURGER hero and its unchanged context message.
- Full application browser regression across all six languages/themes remains to be run in an environment with the application server and its configured data. No deployment was performed; EasyPanel remains the user's deployment path.
