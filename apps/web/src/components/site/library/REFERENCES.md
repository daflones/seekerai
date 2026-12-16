# Referências por nicho — varredura de design

Mapa de padrões extraído de awwwards/codexrui/21st.dev/cases reais.
Cada nicho lista: elementos premiados observados → como traduzimos
pra element library (ids do registry entre `[]`).

## barbearia
Refs: PREMIUM BARBER SHOP (cinematic hero video, TV wall gallery,
walkthrough), CRISP (home animation, portfolio), Blind Barber
(one-page scroll), Porem ("meet our barbers" gallery), Monolith.
- Paleta quase-preta + acento metal; display type pesada.
- Hero cinematográfico [fixo], corredor 3D de corte [fixo],
  equipe em galeria [fixo], manifesto linha-gigante
  [`story.manifesto`], antes/depois [`media.beforeafter`],
  word-band com serviços [fixo marquee], timetable não se aplica.
- Extras válidos: manifesto, beforeafter, steps, maskvideo, tiers.

## tattoo
Refs: Monolith Studio (SOTD — near-black, type de "massa", artist
roster CMS, scroll vertical editorial por artista), Tattoo Digital
(works grid, garage blog), Wonderkin.
- Roster de artistas é SEÇÃO CENTRAL [`team.roster`],
  portfólio editorial grande [`media.lookbook`],
  manifesto "permanência" [`story.manifesto`],
  processo (consulta→risco→sessão→aftercare) [`info.steps`],
  before/after cura [`media.beforeafter`].

## beleza / clínica estética
Refs: Odyssée (SOTD — evidence-based, calma, transições suaves),
Likha (gradient transition mask), Bellezza, Aesthetic Lab (minimal
motion, clean).
- Vitrine de tratamentos clicável [`showcase.spotlight`],
  antes/depois [`media.beforeafter`], lookbook sereno
  [`media.lookbook`], tiers de pacotes [`pricing.tiers`],
  roster de especialistas [`team.roster`].
- Motion contido: revelações suaves, nada agressivo.

## varejo / loja de roupa / ótica / flora
Refs: Jorik (SOTD — image follows mouse), NAMESAKE (PDP gallery,
community gallery, stadium menu), SOLE STUDIO (fly-to-cart),
codexrui clothing store (tilt cards), WOOZ (product view),
G-Star (drag/select).
- VITRINE CLICÁVEL é o carro-chefe [`showcase.spotlight` —
  clique → peça vem pra perto com tilt+glare],
  vitrine carrossel [`showcase.carousel`],
  index editorial com imagem seguindo o mouse [`index.hover`],
  lookbook [`media.lookbook`], orbit chips [`hero.orbit`],
  bento de coleção [`grid.bento`].

## trattoria / café / padaria / açougue / mercado
Refs: Quay House (parallax content + interactive menu + food
cards), Vita Lenta (logo blend w/ video, interactive visual menu),
Fern (fullscreen menu, wine list, day/night colorways), Tastavents
(ingredientes → experiência, menu journey), The Olly (intro scroll),
Ferrucci's (editorial food photography, menu como magazine).
- Headline mascarada por vídeo de comida [`text.maskvideo`],
  menu categorizado com leaders [`menu.board`],
  índice de pratos c/ foto flutuante [`index.hover`],
  lookbook de pratos [`media.lookbook`], filmstrip de fotos
  [`media.filmstrip`], horário/visita [`info.hours`],
  manifesto da casa [`story.manifesto`].

## studio / gym / pilates
Refs: Phive Clubs (SOTD — responsive type anim, classes timetable,
multi-slide header), Gymbox (outlined type menu, floating video
scroll), Fenriz (photo cut-outs + filtro único), Trevor Blount
(scrolling storytelling), Fitlab (slideshow).
- Timetable de aulas [`plan.timetable` — horarios estruturados],
  passos "primeira aula" [`info.steps`], tiers/planos
  [`pricing.tiers`], manifesto energético [`story.manifesto`],
  bento de modalidades [`grid.bento`], reels rail [`media.reels`].

## clínica / saúde
Refs: Odyssée, Kindred Pet Care (ilustração suave), Aesthetic Lab.
- Credibilidade > brilho: steps do atendimento [`info.steps`],
  roster de especialistas [`team.roster`], FAQ [`info.faq`],
  reviews spotlight [`proof.spotlight`], hours [`info.hours`].

## imobiliária / arquitetura / construção
Refs: Rietveld (SOTD — grid↔list transitions), Supra (minimal),
JDG (rollover menu), J Davis (storytelling + rugged), Varino.
- Portfólio em grade editorial [`media.lookbook`],
  projetos em índice c/ preview [`index.hover`],
  manifesto de obra [`story.manifesto`], timeline de fases
  [`process.timeline`], before/after de obra [`media.beforeafter`],
  bento de números [`grid.bento`].

## auto / detailing / assistência
Refs: RAYTH, J Davis (rugged+refined), Forge Automotive (SOTD).
- Before/after é O elemento [`media.beforeafter`],
  filmstrip de trabalhos [`media.filmstrip`],
  steps do serviço [`info.steps`], manifesto [`story.manifesto`],
  maskvideo de carro [`text.maskvideo`].

## hotel / eventos / viagem
Refs: Tengile MalaMala (SOTD — cinematic storytelling, timeline,
micro-interactions), Hotel Castel (rooms/suites scroll, restaurant
teaser), Trawelt (SOTD — 3D hero, number interactions),
Tours Chanteclerc (destination tiles), Faith Ibiza (booking).
- Suites/experiências em scroll [`showcase.spotlight`/`media.lookbook`],
  timeline de estadia [`process.timeline`], stats grandes
  [stats band fixo], manifesto [`story.manifesto`],
  maskvideo paisagem [`text.maskvideo`].

## educação
Refs: Bettr Academy (SOTD — course cards, stack cards, bento/tab
grids, sticker transition), ETIC (elementos interativos),
The Online School (subject card interactions), School of Motion.
- Cards de cursos [`showcase.spotlight`], bento [`grid.bento`],
  steps de matrícula [`info.steps`], tiers [`pricing.tiers`].

## pet / farmácia
Refs: Kindred Pet Care (ilustração calorosa), BowlHome, dog daycare
(playful animation + video).
- Filmstrip de pets [`media.filmstrip`], steps [`info.steps`],
  hours [`info.hours`], vitrine de serviços [`showcase.spotlight`].

## corporativo
Refs: Supra, Rietveld — minimal editorial.
- Manifesto [`story.manifesto`], steps [`info.steps`],
  roster [`team.roster`], index hover [`index.hover`],
  bento [`grid.bento`].

## Padrões transversais premiados (valem pra tudo)
- Image-follows-cursor em listas (Jorik) → `CursorTrail`/`index.hover`
- Masked-type sobre vídeo (Le Pain Quotidien) → `text.maskvideo`
- Gradient transition mask (Likha) → transição de seção
- Stack cards (Bettr) → `deals.stack`
- Before/after slider (detailing/estética) → `media.beforeafter`
- Timetable (Phive) → `plan.timetable`
- Bento grid (Bettr) → `grid.bento`
- Timeline vertical (Tengile/J Davis) → `process.timeline`
- Split CTA final → `cta.split`
- Números gigantes (Trawelt) → stats band (fixo)
- Scroll-driven reveal via CSS `animation-timeline: view()`
  (funciona no doc estático do editor, sem JS)

## Varredura ThemeWagon (previews reais, por nicho)

Vocabulário extraído dos templates mais baixados (downloads = prova
de que o padrão converte). Novos elementos entre `[]`.

### trattoria/café/padaria — Feane (136k), Restoran (72k), Pizza (32k),
### Yummy (17k), Klassy Cafe (10k), Koppee (10k), Coffee Blend (16k),
### Baker (15k), Pato (13k), Caviar (8k), GrandCoffee, Delfood (13k)
- **Formulário "Book a Table"** — banda escura com campos (data,
  pessoas) + CTA [`booking.bar`]
- **Cards de promoção** — "Tasty Thursdays 20% Off" (tag+título+CTA)
  [`promo.cards` — além do deals.stack]
- **Menu com filtro de categoria** — pills All/Burger/Pizza + cards
  c/ foto+nome+desc+preço [`menu.tabs` — variante de serviços]
- Footer: opening hours + contact + newsletter

### imobiliária — Property (28k), Garo Estate (29k), Homeland (11k),
### RoyalEstate (7k), South (6k), Uptown (5k), Findstate (5k), Stated
- Hero com barra de busca ("dream home" + search)
- **Listing cards** — foto, PREÇO em badge, endereço, meta pills
  (2 beds · 2 baths), "See details" [`listing.cards` — variante]
- Split "feature stats" (2M Properties / Top Rated Agents + counters)
- Grid "Our Agents" (foto, nome, role, bio) [`finder.roster`]
- Mega footer 3 colunas + newsletter

### hotel/viagem — Keto (20k), Royal (22k), Sona (18k), Montana (15k),
### Sogo (13k), Hotelier (12k), Travela (18k), Adventure (15k)
- **Booking bar no hero** (Arrival/Departure/Book Now) [`booking.bar`]
- Rooms grid (foto+nome+desc) [`listing.cards`]
- Destination tiles + gallery + blog cards

### clínica — Clinic/BootstrapMade (12k), Health Center (11k), A1 Pharmacy
- **Trust badges** no topo (Accredited · 24/7 Emergency · 4.9/5)
  [`perks.bar`]
- **Emergency strip** — "Emergency Services 24/7" + botão ligar
  [`emergency.strip`]
- Department cards — foto+título+desc+bullets+"Explore"
  [`feature.cards` — variante de serviços]
- **"Find A Doctor"** — pills de especialidade + cards (foto, nome,
  anos exp, ★rating+n reviews, Book Now) [`finder.roster`]
- Card "Next Available Today 2:30 PM" no hero (→ booking.bar note)

### educação — Elearning (70k!), Edu Meeting (27k), KidKinder (22k),
### Grad School (19k), Kider (17k), Courses (17k), Scholar (15k),
### TopicListing (15k), Mentor (15k), Edukate (15k), eLearning TW (12k)
- **Categories grid** — tiles c/ imagem + "49 Courses" count
  [`category.tiles`]
- Course cards — preço em badge + rating (123) + instructor +
  duration+students meta [`listing.cards`]
- Instructors grid [`finder.roster`]
- Feature row 4 ícones (Skilled Instructors/Online Classes…) [`perks.bar`]

### varejo/fashion — Kaira (50k), CozaStore (55k), Ogani (94k),
### Fruitables (64k), MaleFashion (39k), ZayShop (37k), Ashion (27k),
### Hexashop (26k), Footwear (20k), Karl (16k), Electro (22k)
- **Service bar** — "Book appointment · Pick up in store · Special
  packaging · Free returns" (4 ícones) [`perks.bar`]
- **Category tiles** — "Shop for men/women/accessories"
  [`category.tiles`]
- New Arrivals / Best Sellers grid (product cards + preço)
  [`listing.cards`]
- Collection feature band (split + Shop Collection) [`cta.split`]
- Instagram strip + newsletter + logo wall

### eventos — TheEvent (8k), Eventon Christmas (25k), Conference Lite
### (10k), Manup (7k), Eventcon (7k), Agenda (6k), Nuptial (8k)
- Countdown timer + speakers grid [`finder.roster`]
- Schedule/agenda timeline [`plan.timetable`]
- Pricing tiers + venue gallery

### studio/gym/yoga — Fitness (10k), Energym, Gym2, Gymer, YogaDay,
### Yogaflex (5k), Zogin, Meditative, Yogalax
- **Class timetable** semanal [`plan.timetable`]
- Trainers grid + BMI/pricing + testimonials

### construção — Builderz (17k), ConstructionCompany (12k), Wilcon (9k),
### WEBUILD (7k), Raising (7k), Handyman (4k)
- Service cards grandes c/ foto [`feature.cards`]
- Projects carousel + counters + quote form [`booking.bar`]

### auto — CarServ (16k), CarWash (3k)
- Service cards + emergency/24h strip [`emergency.strip`]
- Booking form + counters

### corporativo/agency — VillaAgency (13k), GrowMark (17k), SEO Master
### (12k), DGcom (11k), Jadoo (21k), Studiova (6k), Mueller (5k)
- Case/portfolio grid + services accordion + team + counters
- [`feature.cards` + `finder.roster`]

### pet — PetSitting (12k), Anipat (5k), PetCare (4k)
- Services cards + fun counters + pricing + appointment form

### arquitetura/interior — Balay (13k), iStudio (8k), Staging (7k),
### Woodrox (6k), Klift (4k), Harbor (3k), Freya (premium)
- Portfolio masonry + services + team + project index

## Padrões transversais ThemeWagon (todos os nichos)
- Booking/reservation bar com campos → `booking.bar`
- Emergency/urgent strip com telefone → `emergency.strip`
- Perks/icons bar (4 itens) → `perks.bar`
- Category tiles com contagem → `category.tiles`
- Filter pills (categoria/especialidade) → `menu.tabs`+`finder.roster`
- Cards com preço-badge + meta pills → `listing.cards`
- Timetable semanal → `plan.timetable`
- Offer cards com desconto → `promo.cards`
- Feature rows alternadas (dept/rooms) → `feature.cards`
