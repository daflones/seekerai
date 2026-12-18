/* Direção de arte dos sites gerados.
   Cada nicho tem várias direções (catálogo abaixo), extraídas dos
   templates mais baixados do ThemeWagon por nicho (ver REFERENCIAS-THEMEWAGON.md):
   tipografia, tratamento do título, composição do hero, forma dos botões,
   divisor de seção e mood claro/escuro. O gerador escolhe UMA direção por
   estabelecimento (estilo do Instagram + categoria + hash do slug), então
   duas barbearias/pizzarias da mesma cidade não saem com a mesma cara.

   O catálogo é dado puro: o gen-service espelha só os ids e as dicas de
   escolha (apps/gen-service/src/art-direction.ts) e o teste de paridade
   garante que os dois lados conhecem as mesmas direções. */

export type HeroKind = "bleed" | "cutout" | "block" | "editorial" | "split" | "centered" | "collage";
export type EmStyle = "italic" | "accent" | "script" | "outline";
export type ButtonShape = "pill" | "square" | "soft";
export type Divider = "none" | "wave" | "torn" | "angle" | "drip";

export interface DirectionPalette {
  bg: string; bg2: string; panel: string; panel2: string;
  text: string; muted: string; accent: string; accent2: string;
  accentInk: string; espresso: string;
}

export interface ArtDirection {
  id: string;
  nome: string;
  /** Templates do ThemeWagon que inspiraram a direção (QA/catálogo). */
  refs: string[];
  hero: HeroKind;
  display: string;
  body: string;
  /** Fonte manuscrita do "kicker" acima do título (Feane, CakeZone, Salone). */
  script?: string;
  caps: boolean;
  weight: number;
  /** letter-spacing do título (em). */
  tracking: number;
  em: EmStyle;
  button: ButtonShape;
  divider: Divider;
  mood: "light" | "dark";
  /** Paleta de partida — o acento do Instagram/Brand Kit substitui accent/accent2. */
  cores: DirectionPalette;
}

const D = (d: ArtDirection) => d;

export const ART_DIRECTIONS: Record<string, ArtDirection> = {
  /* ---------------- Comida ---------------- */
  "bistro-noir": D({
    id: "bistro-noir", nome: "Bistrô noturno", refs: ["Restaurantly", "Pato", "Lounge", "Tasty", "Caviar"],
    hero: "bleed", display: "Playfair Display", body: "DM Sans", caps: false, weight: 600, tracking: -0.01,
    em: "italic", button: "square", divider: "none", mood: "dark",
    cores: { bg: "#0d0b09", bg2: "#14110d", panel: "#1a1612", panel2: "#211c16", text: "#f4ede2", muted: "#b0a491", accent: "#cda45e", accent2: "#e3c68e", accentInk: "#15100a", espresso: "#060504" },
  }),
  "street-bold": D({
    id: "street-bold", nome: "Street food parrudo", refs: ["Feane", "Restoran", "Pizza", "BurgerKing", "Meatking"],
    hero: "cutout", display: "Oswald", body: "Figtree", script: "Dancing Script", caps: true, weight: 700, tracking: 0,
    em: "accent", button: "pill", divider: "none", mood: "dark",
    cores: { bg: "#151618", bg2: "#1c1e21", panel: "#222428", panel2: "#2a2d31", text: "#f6f3ee", muted: "#a9a8a3", accent: "#ffbe33", accent2: "#ff7a1a", accentInk: "#1a1205", espresso: "#0b0c0d" },
  }),
  "fresh-pop": D({
    id: "fresh-pop", nome: "Cozinha pop clara", refs: ["Sarab", "Yummy", "Foodwagon", "Delfood"],
    hero: "cutout", display: "Bricolage Grotesque", body: "Figtree", caps: false, weight: 800, tracking: -0.03,
    em: "accent", button: "pill", divider: "none", mood: "light",
    cores: { bg: "#fffaf5", bg2: "#fbf1e7", panel: "#ffffff", panel2: "#fdf3ea", text: "#1e1a17", muted: "#776c63", accent: "#e1251b", accent2: "#ffb22c", accentInk: "#fff8f2", espresso: "#180d08" },
  }),
  "cantina-rustica": D({
    id: "cantina-rustica", nome: "Cantina rústica", refs: ["Dingo", "Koppee", "Coffee Blend", "Mammas Kitchen"],
    hero: "split", display: "Zilla Slab", body: "Karla", script: "Caveat", caps: false, weight: 700, tracking: -0.01,
    em: "script", button: "square", divider: "torn", mood: "light",
    cores: { bg: "#f6f0e6", bg2: "#efe5d5", panel: "#fcf8f1", panel2: "#f2e8d8", text: "#2d2118", muted: "#83705d", accent: "#b4432a", accent2: "#d79a4a", accentInk: "#fff6ec", espresso: "#1d130c" },
  }),
  "doce-atelie": D({
    id: "doce-atelie", nome: "Ateliê de doces", refs: ["Chocolux", "Klassy Cafe", "CakeZone", "Baker"],
    hero: "block", display: "DM Serif Display", body: "Nunito Sans", script: "Pacifico", caps: false, weight: 400, tracking: -0.01,
    em: "script", button: "pill", divider: "drip", mood: "light",
    cores: { bg: "#fff8f3", bg2: "#fbeee4", panel: "#ffffff", panel2: "#fcefe6", text: "#3a2419", muted: "#8f7366", accent: "#6b3a26", accent2: "#f08a5d", accentInk: "#fff7f1", espresso: "#24120a" },
  }),
  "cafe-torra": D({
    id: "cafe-torra", nome: "Torrefação escura", refs: ["Coffo", "Koppee", "Coffee", "GrandCoffee"],
    hero: "bleed", display: "Archivo Black", body: "Work Sans", script: "Kaushan Script", caps: true, weight: 400, tracking: 0.01,
    em: "script", button: "square", divider: "torn", mood: "dark",
    cores: { bg: "#17110d", bg2: "#1f1712", panel: "#261d17", panel2: "#2e241c", text: "#f5ece2", muted: "#b39f8c", accent: "#d39b5a", accent2: "#f0c28a", accentInk: "#1c130b", espresso: "#0c0805" },
  }),
  "editorial-claro": D({
    id: "editorial-claro", nome: "Editorial claro", refs: ["Salone", "Sona", "Mellow", "Tasty"],
    hero: "editorial", display: "Cormorant Garamond", body: "Manrope", caps: false, weight: 500, tracking: -0.01,
    em: "italic", button: "pill", divider: "none", mood: "light",
    cores: { bg: "#faf6ef", bg2: "#f2ecdf", panel: "#fffdf8", panel2: "#f7f0e3", text: "#33291c", muted: "#8b7f6d", accent: "#a9853f", accent2: "#c9a869", accentInk: "#fffaf0", espresso: "#1b140d" },
  }),
  "feira-fresca": D({
    id: "feira-fresca", nome: "Feira fresca", refs: ["Vegefoods", "Fruitkha", "FarmFresh", "Organic"],
    hero: "cutout", display: "Amatic SC", body: "Poppins", caps: false, weight: 700, tracking: 0.01,
    em: "accent", button: "pill", divider: "wave", mood: "light",
    cores: { bg: "#f8faf2", bg2: "#eef4e2", panel: "#ffffff", panel2: "#f1f6e7", text: "#1f2e1a", muted: "#6e7d63", accent: "#5c9e31", accent2: "#f2a516", accentInk: "#f6fcef", espresso: "#132010" },
  }),
  "mercado-oferta": D({
    id: "mercado-oferta", nome: "Mercado de ofertas", refs: ["FreshCart", "FoodMart", "Foody"],
    hero: "block", display: "Archivo", body: "Inter", caps: false, weight: 800, tracking: -0.03,
    em: "accent", button: "soft", divider: "none", mood: "light",
    cores: { bg: "#f5f7f3", bg2: "#ecf0e8", panel: "#ffffff", panel2: "#f0f3ec", text: "#162016", muted: "#647062", accent: "#078a07", accent2: "#ffc21a", accentInk: "#f4fff4", espresso: "#0c160c" },
  }),
  "brasa-acougue": D({
    id: "brasa-acougue", nome: "Brasa e corte", refs: ["Steakshop", "TheGrill", "Restoran"],
    hero: "bleed", display: "Barlow Condensed", body: "Barlow", caps: true, weight: 800, tracking: 0.01,
    em: "accent", button: "square", divider: "angle", mood: "dark",
    cores: { bg: "#120d0b", bg2: "#1a1310", panel: "#211814", panel2: "#2a1f1a", text: "#f6ece6", muted: "#b49d93", accent: "#d8452b", accent2: "#f09a4a", accentInk: "#fff4ef", espresso: "#090605" },
  }),

  /* ---------------- Beleza / barbearia ---------------- */
  "barber-classic": D({
    id: "barber-classic", nome: "Barbearia clássica", refs: ["Brber", "Haircare", "Barberz"],
    hero: "bleed", display: "Oswald", body: "Poppins", caps: true, weight: 700, tracking: 0.01,
    em: "accent", button: "square", divider: "none", mood: "dark",
    cores: { bg: "#0f0d0b", bg2: "#171411", panel: "#1d1915", panel2: "#25201b", text: "#f3ece1", muted: "#a99c89", accent: "#d19f68", accent2: "#e9c79b", accentInk: "#17100a", espresso: "#070605" },
  }),
  "barber-vintage": D({
    id: "barber-vintage", nome: "Barbearia vintage", refs: ["Razor", "Men's Hair Salon"],
    hero: "split", display: "Abril Fatface", body: "Source Sans 3", caps: false, weight: 400, tracking: 0,
    em: "italic", button: "square", divider: "none", mood: "dark",
    cores: { bg: "#140f0a", bg2: "#1b150f", panel: "#221a13", panel2: "#2a2118", text: "#f2e8da", muted: "#ad9d87", accent: "#b47f41", accent2: "#d9ab72", accentInk: "#160f07", espresso: "#090603" },
  }),
  "barber-street": D({
    id: "barber-street", nome: "Barbearia urbana", refs: ["Alotan", "BarberX"],
    hero: "bleed", display: "Bebas Neue", body: "Manrope", script: "Kaushan Script", caps: true, weight: 400, tracking: 0.02,
    em: "script", button: "square", divider: "angle", mood: "dark",
    cores: { bg: "#0c0c0e", bg2: "#131316", panel: "#19191d", panel2: "#202025", text: "#f1f1f3", muted: "#9d9da6", accent: "#ff6d24", accent2: "#ffb27a", accentInk: "#160a03", espresso: "#050506" },
  }),
  "salon-luxe": D({
    id: "salon-luxe", nome: "Salão luxo", refs: ["Salone", "Energen", "Sona"],
    hero: "split", display: "Prata", body: "Work Sans", script: "Great Vibes", caps: false, weight: 400, tracking: 0,
    em: "script", button: "square", divider: "none", mood: "light",
    cores: { bg: "#f8f6f2", bg2: "#efebe4", panel: "#ffffff", panel2: "#f3efe8", text: "#2a2520", muted: "#857b70", accent: "#b8925a", accent2: "#d9bf8f", accentInk: "#1c150c", espresso: "#1a1612" },
  }),
  "glam-bold": D({
    id: "glam-bold", nome: "Glam vibrante", refs: ["Careo", "PerfectCut", "Labspa", "Pretty"],
    hero: "block", display: "Montserrat", body: "Montserrat", caps: true, weight: 800, tracking: -0.01,
    em: "outline", button: "pill", divider: "wave", mood: "light",
    cores: { bg: "#fff7f9", bg2: "#fdeaf0", panel: "#ffffff", panel2: "#fcedf2", text: "#2a1620", muted: "#8c6f7c", accent: "#d6245f", accent2: "#ff9fc0", accentInk: "#fff3f7", espresso: "#1c0a12" },
  }),
  "spa-zen": D({
    id: "spa-zen", nome: "Spa sereno", refs: ["Energen", "Meditative", "Yogalax", "Yoga"],
    hero: "centered", display: "EB Garamond", body: "Jost", caps: true, weight: 400, tracking: 0.14,
    em: "italic", button: "square", divider: "wave", mood: "light",
    cores: { bg: "#f6f5f0", bg2: "#ecebe3", panel: "#fdfdfa", panel2: "#f0efe8", text: "#2b2e27", muted: "#7c8174", accent: "#6c7d4f", accent2: "#c9b38a", accentInk: "#f8faf3", espresso: "#171a14" },
  }),

  /* ---------------- Saúde ---------------- */
  "clinica-clara": D({
    id: "clinica-clara", nome: "Clínica moderna", refs: ["Clinic", "MediLab", "Docmed", "Novena", "Dental Pro"],
    hero: "split", display: "Plus Jakarta Sans", body: "Inter", caps: false, weight: 800, tracking: -0.03,
    em: "accent", button: "pill", divider: "none", mood: "light",
    cores: { bg: "#f6f9fd", bg2: "#ebf2fa", panel: "#ffffff", panel2: "#eef4fb", text: "#14233a", muted: "#62718a", accent: "#175cdd", accent2: "#5fa1ff", accentInk: "#f3f8ff", espresso: "#0b1628" },
  }),
  "clinica-acolhedora": D({
    id: "clinica-acolhedora", nome: "Cuidado acolhedor", refs: ["Orthoc", "Dentista", "Dentacare", "Healthcouch"],
    hero: "bleed", display: "Nunito", body: "Nunito Sans", caps: false, weight: 800, tracking: -0.01,
    em: "accent", button: "pill", divider: "wave", mood: "light",
    cores: { bg: "#f3faf8", bg2: "#e5f3ef", panel: "#ffffff", panel2: "#eaf6f2", text: "#123a32", muted: "#5d7f77", accent: "#178066", accent2: "#7cd1b8", accentInk: "#effcf8", espresso: "#0a231d" },
  }),
  "clinica-premium": D({
    id: "clinica-premium", nome: "Consultório premium", refs: ["Dente", "MediCloud", "CardioCare"],
    hero: "editorial", display: "Fraunces", body: "IBM Plex Sans", caps: false, weight: 400, tracking: -0.02,
    em: "italic", button: "soft", divider: "none", mood: "light",
    cores: { bg: "#f4f1ea", bg2: "#ebe6db", panel: "#fcfbf8", panel2: "#efeae0", text: "#1f2a2c", muted: "#6c7472", accent: "#00525c", accent2: "#ff8d6d", accentInk: "#eefafb", espresso: "#0d1a1c" },
  }),
  "farmacia-verde": D({
    id: "farmacia-verde", nome: "Farmácia de bairro", refs: ["A1 Pharmacy", "Medic Care", "PrimeCare"],
    hero: "block", display: "Archivo", body: "Archivo", caps: false, weight: 700, tracking: -0.03,
    em: "accent", button: "square", divider: "none", mood: "light",
    cores: { bg: "#f2f3f1", bg2: "#e6e9e4", panel: "#ffffff", panel2: "#eceee9", text: "#072a1d", muted: "#5b6d64", accent: "#0b5c3c", accent2: "#cdeb3f", accentInk: "#f1fff6", espresso: "#04180f" },
  }),

  /* ---------------- Movimento ---------------- */
  "gym-power": D({
    id: "gym-power", nome: "Academia potência", refs: ["Gymlife", "Zacson", "Training Studio", "Fitness"],
    hero: "bleed", display: "Oswald", body: "Barlow", caps: true, weight: 700, tracking: 0,
    em: "outline", button: "square", divider: "angle", mood: "dark",
    cores: { bg: "#0b0b0c", bg2: "#121214", panel: "#18181b", panel2: "#202024", text: "#f4f4f5", muted: "#a1a1aa", accent: "#f36100", accent2: "#ff9a4d", accentInk: "#150800", espresso: "#040405" },
  }),
  "studio-clean": D({
    id: "studio-clean", nome: "Estúdio funcional", refs: ["Gutim", "Terapia", "Sportfit"],
    hero: "split", display: "Poppins", body: "Poppins", caps: true, weight: 800, tracking: -0.02,
    em: "accent", button: "pill", divider: "none", mood: "light",
    cores: { bg: "#f6f6f4", bg2: "#ececE8", panel: "#ffffff", panel2: "#f0f0ec", text: "#141414", muted: "#6b6b66", accent: "#ff4d2e", accent2: "#ffb199", accentInk: "#fff5f2", espresso: "#0a0a0a" },
  }),
  "fight-club": D({
    id: "fight-club", nome: "Arte marcial", refs: ["Zacson", "Gymer", "Crossfit 2"],
    hero: "bleed", display: "Teko", body: "Barlow", caps: true, weight: 600, tracking: 0.02,
    em: "outline", button: "square", divider: "angle", mood: "dark",
    cores: { bg: "#0a0a0d", bg2: "#111116", panel: "#17171d", panel2: "#1e1e25", text: "#f2f2f5", muted: "#9e9eab", accent: "#e01a1a", accent2: "#ff6b5a", accentInk: "#fff3f3", espresso: "#030304" },
  }),

  /* ---------------- Espaços e serviços ---------------- */
  "obra-forte": D({
    id: "obra-forte", nome: "Obra robusta", refs: ["ConstructionCompany", "Wilcon", "WEBUILD", "Builderz"],
    hero: "bleed", display: "Barlow", body: "Barlow", caps: true, weight: 900, tracking: -0.01,
    em: "accent", button: "square", divider: "angle", mood: "light",
    cores: { bg: "#f7f6f3", bg2: "#eceae5", panel: "#ffffff", panel2: "#f0eee9", text: "#1b1d20", muted: "#6b6e73", accent: "#ff5f13", accent2: "#ffb380", accentInk: "#1a0b03", espresso: "#0f1012" },
  }),
  "oficina-tech": D({
    id: "oficina-tech", nome: "Oficina técnica", refs: ["CarServ", "AutoRepair", "Carwash", "AirCon"],
    hero: "split", display: "Barlow Condensed", body: "Barlow", caps: true, weight: 700, tracking: 0.01,
    em: "accent", button: "square", divider: "angle", mood: "dark",
    cores: { bg: "#0e1726", bg2: "#132036", panel: "#182842", panel2: "#1e304d", text: "#eef3fb", muted: "#9aabc4", accent: "#d81324", accent2: "#ff6b6b", accentInk: "#fff1f2", espresso: "#060b14" },
  }),
  "arquitetonica": D({
    id: "arquitetonica", nome: "Arquitetônica", refs: ["Arclabs", "Archi", "Arcade", "Arkitektur"],
    hero: "bleed", display: "Roboto Condensed", body: "Inter", caps: true, weight: 700, tracking: -0.02,
    em: "outline", button: "square", divider: "none", mood: "light",
    cores: { bg: "#f4f4f2", bg2: "#e9e9e6", panel: "#ffffff", panel2: "#eeeeeb", text: "#141414", muted: "#6e6e6a", accent: "#b78d65", accent2: "#d9c1a8", accentInk: "#1a120a", espresso: "#0b0b0b" },
  }),
  "imovel-confianca": D({
    id: "imovel-confianca", nome: "Imobiliária de confiança", refs: ["Property", "Homeland", "Findstate", "Garo Estate"],
    hero: "split", display: "Work Sans", body: "Work Sans", caps: false, weight: 700, tracking: -0.03,
    em: "accent", button: "pill", divider: "none", mood: "light",
    cores: { bg: "#f7f8f7", bg2: "#ecefee", panel: "#ffffff", panel2: "#f0f3f2", text: "#132322", muted: "#62716f", accent: "#005555", accent2: "#d4b06a", accentInk: "#effbfb", espresso: "#081515" },
  }),
  "resort": D({
    id: "resort", nome: "Hospedagem cinematográfica", refs: ["Sona", "Sogo", "Royal", "Montana", "Hotelier"],
    hero: "bleed", display: "Lora", body: "Jost", caps: false, weight: 500, tracking: -0.01,
    em: "italic", button: "square", divider: "none", mood: "light",
    cores: { bg: "#f8f6f1", bg2: "#efebe2", panel: "#ffffff", panel2: "#f3efe7", text: "#1e2430", muted: "#727885", accent: "#c09a5b", accent2: "#e2c88f", accentInk: "#17110a", espresso: "#0f131b" },
  }),
  "aventura": D({
    id: "aventura", nome: "Aventura", refs: ["Jadoo", "Travela", "Adventure", "Travelista"],
    hero: "bleed", display: "Poppins", body: "Poppins", script: "Caveat", caps: true, weight: 800, tracking: -0.02,
    em: "script", button: "pill", divider: "wave", mood: "light",
    cores: { bg: "#f5f9fb", bg2: "#e7f1f6", panel: "#ffffff", panel2: "#edf5f9", text: "#11263a", muted: "#61788c", accent: "#f1a501", accent2: "#df6951", accentInk: "#1a1200", espresso: "#081420" },
  }),

  /* ---------------- Loja / pessoas ---------------- */
  "vitrine-minimal": D({
    id: "vitrine-minimal", nome: "Vitrine minimalista", refs: ["Minishop", "Zay Shop", "Eshopper"],
    hero: "split", display: "Josefin Sans", body: "DM Sans", caps: true, weight: 300, tracking: 0.08,
    em: "italic", button: "pill", divider: "none", mood: "light",
    cores: { bg: "#fbfaf8", bg2: "#f2f0ec", panel: "#ffffff", panel2: "#f5f3ef", text: "#111111", muted: "#76736d", accent: "#111111", accent2: "#c9a183", accentInk: "#ffffff", espresso: "#000000" },
  }),
  "loja-pop": D({
    id: "loja-pop", nome: "Loja colorida", refs: ["Coloshop", "Hexashop", "Aroma", "BloomShop"],
    hero: "collage", display: "Syne", body: "Figtree", caps: false, weight: 800, tracking: -0.03,
    em: "accent", button: "pill", divider: "none", mood: "light",
    cores: { bg: "#fdfbf8", bg2: "#f6f1ea", panel: "#ffffff", panel2: "#f8f3ed", text: "#1c1b22", muted: "#737080", accent: "#fe4c50", accent2: "#384aeb", accentInk: "#fff4f4", espresso: "#0d0c12" },
  }),
  "playful": D({
    id: "playful", nome: "Alegre e acolhedor", refs: ["Kider", "KidKinder", "PetSitting", "Anipat"],
    hero: "cutout", display: "Fredoka", body: "Nunito", script: "Caveat", caps: false, weight: 700, tracking: -0.01,
    em: "accent", button: "pill", divider: "wave", mood: "light",
    cores: { bg: "#fff8f1", bg2: "#fdeedd", panel: "#ffffff", panel2: "#fef1e3", text: "#2b2233", muted: "#7c7086", accent: "#e8461f", accent2: "#17a2b8", accentInk: "#fff6f2", espresso: "#170f1d" },
  }),
  "advocacia-classica": D({
    id: "advocacia-classica", nome: "Escritório clássico", refs: ["Kanun", "Texas Lawyer", "Lawyer"],
    hero: "split", display: "EB Garamond", body: "Inter", caps: false, weight: 700, tracking: -0.02,
    em: "italic", button: "square", divider: "none", mood: "light",
    cores: { bg: "#f4f2ee", bg2: "#e9e5de", panel: "#fcfbf9", panel2: "#efebe5", text: "#121518", muted: "#676b70", accent: "#121518", accent2: "#b08d57", accentInk: "#f7f3ec", espresso: "#060708" },
  }),
  "corporativo-moderno": D({
    id: "corporativo-moderno", nome: "Corporativo moderno", refs: ["LegalCare", "Judge", "Grad School"],
    hero: "bleed", display: "Plus Jakarta Sans", body: "Inter", caps: false, weight: 800, tracking: -0.03,
    em: "accent", button: "soft", divider: "none", mood: "dark",
    cores: { bg: "#0f1724", bg2: "#152033", panel: "#1a2740", panel2: "#20304d", text: "#eef2f8", muted: "#9aa6ba", accent: "#d4b46a", accent2: "#8fb0e8", accentInk: "#171106", espresso: "#070b12" },
  }),
  "celebracao": D({
    id: "celebracao", nome: "Celebração", refs: ["Nupital", "Forever Lite", "TheEvent"],
    hero: "centered", display: "Cormorant Garamond", body: "Jost", script: "Great Vibes", caps: true, weight: 300, tracking: 0.12,
    em: "script", button: "square", divider: "none", mood: "light",
    cores: { bg: "#f7f4ed", bg2: "#eee9de", panel: "#fdfbf7", panel2: "#f1ece2", text: "#2f3328", muted: "#7f8274", accent: "#3c4234", accent2: "#c9a46a", accentInk: "#f7f4ed", espresso: "#151711" },
  }),
};

/** Direções candidatas por nicho (paleta do gerador). A primeira é a mais
    segura pro nicho; o resto entra pela escolha do estilo/hash. */
export const NICHE_DIRECTIONS: Record<string, string[]> = {
  barbearia: ["barber-classic", "barber-vintage", "barber-street"],
  beleza: ["salon-luxe", "glam-bold", "spa-zen", "editorial-claro"],
  tattoo: ["barber-street", "barber-vintage", "arquitetonica"],
  trattoria: ["bistro-noir", "street-bold", "fresh-pop", "cantina-rustica"],
  cafe: ["cafe-torra", "cantina-rustica", "editorial-claro", "doce-atelie"],
  padaria: ["doce-atelie", "cantina-rustica", "fresh-pop", "cafe-torra"],
  acougue: ["brasa-acougue", "street-bold", "cantina-rustica"],
  mercado: ["feira-fresca", "mercado-oferta", "fresh-pop"],
  clinica: ["clinica-clara", "clinica-acolhedora", "clinica-premium"],
  farmacia: ["farmacia-verde", "clinica-clara", "clinica-acolhedora"],
  otica: ["vitrine-minimal", "clinica-premium", "loja-pop"],
  studio: ["gym-power", "studio-clean", "fight-club", "spa-zen"],
  pet: ["playful", "feira-fresca", "clinica-acolhedora"],
  flora: ["spa-zen", "salon-luxe", "loja-pop"],
  corporativo: ["advocacia-classica", "corporativo-moderno", "clinica-premium"],
  varejo: ["vitrine-minimal", "loja-pop", "glam-bold"],
  hotel: ["resort", "editorial-claro", "spa-zen"],
  educacao: ["playful", "corporativo-moderno", "studio-clean"],
  eventos: ["celebracao", "bistro-noir", "glam-bold"],
  carbono: ["oficina-tech", "gym-power", "arquitetonica"],
  auto: ["oficina-tech", "obra-forte", "gym-power"],
  assistencia: ["oficina-tech", "clinica-clara", "obra-forte"],
  construcao: ["obra-forte", "arquitetonica", "oficina-tech"],
  arquitetura: ["arquitetonica", "editorial-claro", "imovel-confianca"],
  imobiliaria: ["imovel-confianca", "arquitetonica", "resort"],
  viagem: ["aventura", "resort", "fresh-pop"],
  generico: ["editorial-claro", "fresh-pop", "corporativo-moderno"],
};

export function getDirection(id: string | null | undefined): ArtDirection | null {
  return (id && ART_DIRECTIONS[id]) || null;
}

/* ---------- cor: contraste do acento contra a superfície da direção ---------- */

function hexRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}
function lum(hex: string): number | null {
  const c = hexRgb(hex);
  if (!c) return null;
  const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number | null {
  const la = lum(a), lb = lum(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Paleta final: surfaces da direção + acento da marca (fotos/Brand Kit)
    quando ele contrasta com o fundo; senão o acento da própria direção. */
export function directionPalette(
  dir: ArtDirection,
  brand?: { accent?: string; accent2?: string } | null,
): DirectionPalette {
  const p = { ...dir.cores };
  const a = brand?.accent;
  if (a && /^#[0-9a-f]{6}$/i.test(a) && (contrast(a, p.bg) ?? 0) >= 2.6) {
    p.accent = a;
    const l = lum(a) ?? 0.2;
    p.accentInk = l > 0.32 ? "#120d08" : "#fffaf3";
    if (brand?.accent2 && /^#[0-9a-f]{6}$/i.test(brand.accent2)) p.accent2 = brand.accent2;
  }
  return p;
}
