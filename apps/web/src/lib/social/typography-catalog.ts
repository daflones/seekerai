// Catálogo tipográfico curado do Social Studio — fonte única de verdade
// para o allowlist do editor (ART_FONTS deriva daqui), para o digest
// injetado no Brand Strategist e para os previews do Typography Studio.
//
// Metadados são CURADORIA, não verdade absoluta: orientam o especialista
// (IA) na escolha fundamentada — personalidade primeiro, família depois.
// Todas as famílias são Google Fonts sob licença OFL (uso comercial livre)
// e com suporte a latin-ext (português).
//
// pesos_editor = pesos que o motor de render (fonts.ts) realmente baixa
// do Google Fonts (400/700/800). Se a família não oferece um desses pesos,
// ele não existe no render nem no preview — não há fallback silencioso.

export type FontCat =
  | "editorial" | "luxo" | "moderno" | "autoral"
  | "institucional" | "comercial" | "esportivo" | "acolhedor";

export interface FontSpec {
  /** slug estável — usado em combina_com e pelo laboratório. */
  id: string;
  /** nome exato no Google Fonts / no editor. */
  nome: string;
  categoria: FontCat;
  /** classificação tipográfica (garalde, didone, grotesca, humanista…). */
  classe: string;
  /** traços de personalidade dominantes. */
  personalidade: string[];
  /** 1 (neutra) → 5 (muito expressiva/display). */
  expressividade: 1 | 2 | 3 | 4 | 5;
  contraste_tracos: "baixo" | "medio" | "alto" | "extremo";
  x_altura: "baixa" | "media" | "alta";
  /** legibilidade em corpo de texto miúdo. */
  legibilidade_texto: "baixa" | "media" | "alta";
  /** pesos que a família oferece no Google Fonts. */
  pesos_familia: number[];
  italico: boolean;
  /** pesos efetivamente disponíveis no render do SeekerAi (400/700/800). */
  pesos_editor: number[];
  /** papéis em que a família brilha. */
  papel_ideal: ("display" | "titulo" | "texto" | "micro")[];
  /** ids de outras famílias do catálogo com boa harmonia comprovada. */
  combina_com: string[];
  /** cuidado principal de aplicação. */
  cuidado: string;
  licenca: "OFL";
}

const F = (s: FontSpec): FontSpec => s;

export const FONT_CATALOG: FontSpec[] = [
  // ── Editorial / sofisticado ─────────────────────────────────
  F({
    id: "cormorant-garamond", nome: "Cormorant Garamond", categoria: "editorial",
    classe: "serifada garalde (transicional clássica)",
    personalidade: ["elegante", "sensorial", "refinada", "literária"],
    expressividade: 4, contraste_tracos: "alto", x_altura: "baixa",
    legibilidade_texto: "baixa", pesos_familia: [300, 400, 500, 600, 700],
    italico: true, pesos_editor: [400, 500, 600, 700],
    papel_ideal: ["display", "titulo"],
    combina_com: ["manrope", "plus-jakarta-sans", "jost", "mulish"],
    cuidado: "corpo miúdo perde leitura — use só em títulos e destaques",
    licenca: "OFL",
  }),
  F({
    id: "bodoni-moda", nome: "Bodoni Moda", categoria: "editorial",
    classe: "serifada didone (moderna)",
    personalidade: ["dramática", "luxuosa", "autoral", "precisa"],
    expressividade: 5, contraste_tracos: "extremo", x_altura: "baixa",
    legibilidade_texto: "baixa", pesos_familia: [400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["display", "titulo"],
    combina_com: ["plus-jakarta-sans", "urbanist", "inter", "source-sans-3"],
    cuidado: "hastes finas somem em tamanhos pequenos e sobre foto",
    licenca: "OFL",
  }),
  F({
    id: "dm-serif-display", nome: "DM Serif Display", categoria: "editorial",
    classe: "serifada didone de display",
    personalidade: ["elegante", "confiante", "editorial"],
    expressividade: 4, contraste_tracos: "alto", x_altura: "media",
    legibilidade_texto: "baixa", pesos_familia: [400], italico: true,
    pesos_editor: [400], papel_ideal: ["display", "titulo"],
    combina_com: ["dm-sans", "figtree", "manrope", "source-sans-3"],
    cuidado: "um só peso — a hierarquia vem de escala e itálico",
    licenca: "OFL",
  }),
  F({
    id: "libre-caslon-display", nome: "Libre Caslon Display", categoria: "editorial",
    classe: "serifada caslon",
    personalidade: ["tradicional", "institucional", "sóbria"],
    expressividade: 3, contraste_tracos: "alto", x_altura: "baixa",
    legibilidade_texto: "baixa", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["display", "titulo"],
    combina_com: ["source-sans-3", "work-sans", "ibm-plex-sans"],
    cuidado: "sem itálico nem pesos — papel estritamente de título",
    licenca: "OFL",
  }),
  F({
    id: "gfs-didot", nome: "GFS Didot", categoria: "editorial",
    classe: "serifada didone clássica",
    personalidade: ["acadêmica", "luxuosa", "atemporal"],
    expressividade: 4, contraste_tracos: "extremo", x_altura: "baixa",
    legibilidade_texto: "baixa", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["display", "titulo"],
    combina_com: ["plus-jakarta-sans", "outfit", "jost"],
    cuidado: "frágil em corpo pequeno; sem itálico",
    licenca: "OFL",
  }),
  F({
    id: "playfair-display", nome: "Playfair Display", categoria: "editorial",
    classe: "serifada transicional de display",
    personalidade: ["elegante", "romântica", "clássica"],
    expressividade: 4, contraste_tracos: "alto", x_altura: "media",
    legibilidade_texto: "baixa", pesos_familia: [400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["display", "titulo"],
    combina_com: ["inter", "plus-jakarta-sans", "dm-sans", "source-sans-3"],
    cuidado: "onipresente — só usar quando a elegância clássica for a intenção real",
    licenca: "OFL",
  }),
  F({
    id: "lora", nome: "Lora", categoria: "institucional",
    classe: "serifada caligráfica contemporânea",
    personalidade: ["literária", "acolhedora", "equilibrada"],
    expressividade: 3, contraste_tracos: "medio", x_altura: "media",
    legibilidade_texto: "alta", pesos_familia: [400, 500, 600, 700],
    italico: true, pesos_editor: [400, 500, 600, 700],
    papel_ideal: ["titulo", "texto"],
    combina_com: ["montserrat", "figtree", "manrope", "work-sans", "mulish"],
    cuidado: "versátil — funciona sozinha em sistema de uma família",
    licenca: "OFL",
  }),
  F({
    id: "merriweather", nome: "Merriweather", categoria: "institucional",
    classe: "serifada de texto (tela)",
    personalidade: ["sólida", "legível", "confiável"],
    expressividade: 2, contraste_tracos: "medio", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["texto", "titulo"],
    combina_com: ["montserrat", "oswald", "source-sans-3", "raleway"],
    cuidado: "pesada em títulos grandes — prefira nos textos",
    licenca: "OFL",
  }),
  F({
    id: "libre-baskerville", nome: "Libre Baskerville", categoria: "institucional",
    classe: "serifada transicional de texto",
    personalidade: ["clássica", "literária", "séria"],
    expressividade: 2, contraste_tracos: "medio", x_altura: "baixa",
    legibilidade_texto: "alta", pesos_familia: [400, 500, 600, 700], italico: true,
    pesos_editor: [400, 500, 600, 700], papel_ideal: ["texto", "titulo"],
    combina_com: ["montserrat", "raleway", "source-sans-3", "jost", "bricolage-grotesque"],
    cuidado: "corpo estreito — pede entrelinha generosa",
    licenca: "OFL",
  }),

  // ── Luxo contemporâneo ────────────────────────────────────
  F({
    id: "italiana", nome: "Italiana", categoria: "luxo",
    classe: "serifada didone de luxo",
    personalidade: ["luxuosa", "arejada", "minimalista", "fina"],
    expressividade: 4, contraste_tracos: "alto", x_altura: "media",
    legibilidade_texto: "baixa", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["display", "titulo"],
    combina_com: ["jost", "outfit", "tenor-sans", "plus-jakarta-sans"],
    cuidado: "traço fino exige escala grande e fundo limpo",
    licenca: "OFL",
  }),
  F({
    id: "marcellus", nome: "Marcellus", categoria: "luxo",
    classe: "serifada flared (hastes alargadas)",
    personalidade: ["classical", "serena", "premium", "romana"],
    expressividade: 3, contraste_tracos: "medio", x_altura: "media",
    legibilidade_texto: "media", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["titulo", "display"],
    combina_com: ["tenor-sans", "jost", "mulish", "plus-jakarta-sans"],
    cuidado: "um peso — diferencie hierarquia por escala e caixa",
    licenca: "OFL",
  }),
  F({
    id: "prata", nome: "Prata", categoria: "luxo",
    classe: "serifada didone de display",
    personalidade: ["luxuosa", "limpa", "contida"],
    expressividade: 4, contraste_tracos: "alto", x_altura: "media",
    legibilidade_texto: "baixa", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["display", "titulo"],
    combina_com: ["plus-jakarta-sans", "urbanist", "outfit"],
    cuidado: "só display; combina com sans neutras elegantes",
    licenca: "OFL",
  }),
  F({
    id: "tenor-sans", nome: "Tenor Sans", categoria: "luxo",
    classe: "sans humanista de luxo",
    personalidade: ["serena", "premium", "leve", "espaçosa"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "media",
    legibilidade_texto: "media", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["marcellus", "italiana", "cormorant-garamond", "prata"],
    cuidado: "suporte amplo mas sem itálico/pesos — papel de apoio elegante",
    licenca: "OFL",
  }),

  // ── Moderno / elegante ────────────────────────────────────
  F({
    id: "manrope", nome: "Manrope", categoria: "moderno",
    classe: "sans geométrico-humanista",
    personalidade: ["moderna", "limpa", "amigável", "precisa"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [200, 300, 400, 500, 600, 700, 800],
    italico: false, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["cormorant-garamond", "playfair-display", "lora", "bodoni-moda", "fraunces"],
    cuidado: "neutra — sem par serifado expressivo pode ficar anônima",
    licenca: "OFL",
  }),
  F({
    id: "outfit", nome: "Outfit", categoria: "moderno",
    classe: "sans geométrica leve",
    personalidade: ["moderna", "leve", "organizada", "jovem"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: false, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["cormorant-garamond", "dm-serif-display", "italiana", "gfs-didot"],
    cuidado: "pesos finos (100-300) pedem contraste alto de fundo",
    licenca: "OFL",
  }),
  F({
    id: "urbanist", nome: "Urbanist", categoria: "moderno",
    classe: "sans geométrica",
    personalidade: ["urbana", "clean", "contemporânea"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["prata", "bodoni-moda", "fraunces", "dm-serif-display"],
    cuidado: "muito geométrica para marcas rústicas/artesanais",
    licenca: "OFL",
  }),
  F({
    id: "plus-jakarta-sans", nome: "Plus Jakarta Sans", categoria: "moderno",
    classe: "sans geométrico-humanista",
    personalidade: ["moderna", "precisa", "simpática"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [200, 300, 400, 500, 600, 700, 800],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["bodoni-moda", "cormorant-garamond", "fraunces", "prata", "italiana"],
    cuidado: "excelente parceira de serifadas de display",
    licenca: "OFL",
  }),
  F({
    id: "jost", nome: "Jost", categoria: "moderno",
    classe: "sans geométrica (linhagem Futura)",
    personalidade: ["geométrica", "elegante", "retrô-moderna"],
    expressividade: 3, contraste_tracos: "baixo", x_altura: "baixa",
    legibilidade_texto: "media", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "micro"],
    combina_com: ["marcellus", "italiana", "cormorant-garamond", "libre-baskerville"],
    cuidado: "x-height baixa cansa em corpo longo",
    licenca: "OFL",
  }),

  // ── Criativo / autoral ────────────────────────────────────
  F({
    id: "fraunces", nome: "Fraunces", categoria: "autoral",
    classe: "serifada old-style expressiva (eixo SOFT/WONK)",
    personalidade: ["autoral", "expressiva", "quente", "editorial"],
    expressividade: 5, contraste_tracos: "alto", x_altura: "media",
    legibilidade_texto: "media", pesos_familia: [100, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["display", "titulo", "texto"],
    combina_com: ["plus-jakarta-sans", "figtree", "sora", "urbanist", "manrope"],
    cuidado: "forte personalidade — não combina com marcas discretas",
    licenca: "OFL",
  }),
  F({
    id: "syne", nome: "Syne", categoria: "autoral",
    classe: "sans de display experimental",
    personalidade: ["autoral", "vanguardista", "ampla"],
    expressividade: 5, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "baixa", pesos_familia: [400, 500, 600, 700, 800],
    italico: false, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["display", "titulo"],
    combina_com: ["inter", "plus-jakarta-sans", "mulish", "source-sans-3"],
    cuidado: "formas largas dominam a composição — dose mínima",
    licenca: "OFL",
  }),
  F({
    id: "bricolage-grotesque", nome: "Bricolage Grotesque", categoria: "autoral",
    classe: "grotesca expressiva de display",
    personalidade: ["criativa", "imprevisível", "jovem", "artística"],
    expressividade: 5, contraste_tracos: "medio", x_altura: "alta",
    legibilidade_texto: "media", pesos_familia: [200, 300, 400, 500, 600, 700, 800],
    italico: false, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["display", "titulo"],
    combina_com: ["libre-baskerville", "lora", "source-sans-3", "work-sans"],
    cuidado: "alto ruído visual — evitar em marcas institucionais",
    licenca: "OFL",
  }),
  F({
    id: "space-grotesk", nome: "Space Grotesk", categoria: "autoral",
    classe: "grotesca tecnológica",
    personalidade: ["tecnológica", "geométrica", "digital"],
    expressividade: 3, contraste_tracos: "baixo", x_altura: "media",
    legibilidade_texto: "media", pesos_familia: [300, 400, 500, 600, 700],
    italico: false, pesos_editor: [400, 500, 600, 700],
    papel_ideal: ["titulo", "micro"],
    combina_com: ["inter", "lora", "ibm-plex-sans", "fraunces"],
    cuidado: "sotaque tech — inadequada para gastronomia, praia e bem-estar",
    licenca: "OFL",
  }),

  // ── Institucional ─────────────────────────────────────────
  F({
    id: "ibm-plex-sans", nome: "IBM Plex Sans", categoria: "institucional",
    classe: "sans humanista corporativa",
    personalidade: ["institucional", "técnica", "neutra", "global"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700],
    italico: true, pesos_editor: [400, 500, 600, 700],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["lora", "merriweather", "space-grotesk", "source-sans-3"],
    cuidado: "sotaque corporativo — fria para marcas afetivas",
    licenca: "OFL",
  }),
  F({
    id: "source-sans-3", nome: "Source Sans 3", categoria: "institucional",
    classe: "sans humanista de interface",
    personalidade: ["clara", "funcional", "amigável"],
    expressividade: 1, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["texto", "micro", "titulo"],
    combina_com: ["playfair-display", "merriweather", "libre-caslon-display", "libre-baskerville"],
    cuidado: "neutra por natureza — o papel dela é dar voz à parceira",
    licenca: "OFL",
  }),
  F({
    id: "work-sans", nome: "Work Sans", categoria: "institucional",
    classe: "grotesca utilitária",
    personalidade: ["direta", "funcional", "leve"],
    expressividade: 1, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["texto", "micro", "titulo"],
    combina_com: ["lora", "merriweather", "cormorant-garamond", "libre-caslon-display"],
    cuidado: "pesos finos elegantes em títulos; regular anônimo em texto",
    licenca: "OFL",
  }),

  // ── Comercial refinado ────────────────────────────────────
  F({
    id: "figtree", nome: "Figtree", categoria: "comercial",
    classe: "sans geométrico-humanista arredondada",
    personalidade: ["amigável", "comercial", "leve", "otimista"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["fraunces", "dm-serif-display", "lora", "merriweather"],
    cuidado: "leveza pode parecer infantil em marcas premium sóbrias",
    licenca: "OFL",
  }),
  F({
    id: "dm-sans", nome: "DM Sans", categoria: "comercial",
    classe: "sans geométrica de baixo contraste",
    personalidade: ["clean", "comercial", "contida"],
    expressividade: 1, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["texto", "micro", "titulo"],
    combina_com: ["dm-serif-display", "playfair-display", "cormorant-garamond", "bodoni-moda"],
    cuidado: "par natural da DM Serif Display (mesma família conceitual)",
    licenca: "OFL",
  }),
  F({
    id: "archivo", nome: "Archivo", categoria: "comercial",
    classe: "grotesca comercial",
    personalidade: ["forte", "comercial", "urbana"],
    expressividade: 3, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "display"],
    combina_com: ["lora", "merriweather", "libre-baskerville", "dm-serif-display"],
    cuidado: "pesos 800-900 viram display agressivo — medir intensidade",
    licenca: "OFL",
  }),
  F({
    id: "sora", nome: "Sora", categoria: "comercial",
    classe: "sans geométrica digital",
    personalidade: ["tecnológica", "clean", "moderna"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800],
    italico: false, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["fraunces", "lora", "ibm-plex-sans", "merriweather"],
    cuidado: "sotaque digital — evitar em marcas artesanais/térmicas",
    licenca: "OFL",
  }),
  F({
    id: "inter", nome: "Inter", categoria: "comercial",
    classe: "sans neutra de interface",
    personalidade: ["neutra", "funcional", "universal"],
    expressividade: 1, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["texto", "micro", "titulo"],
    combina_com: ["playfair-display", "lora", "cormorant-garamond", "bodoni-moda"],
    cuidado: "invisível por natureza — justificar quando a neutralidade é a intenção",
    licenca: "OFL",
  }),
  F({
    id: "montserrat", nome: "Montserrat", categoria: "comercial",
    classe: "sans geométrica urbana",
    personalidade: ["urbana", "confiante", "comercial"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "media",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["merriweather", "lora", "libre-baskerville", "playfair-display"],
    cuidado: "muito usada — justificar a escolha, não assumir como padrão",
    licenca: "OFL",
  }),
  F({
    id: "poppins", nome: "Poppins", categoria: "comercial",
    classe: "sans geométrica pura",
    personalidade: ["redonda", "amigável", "jovem"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto"],
    combina_com: ["lora", "merriweather", "playfair-display", "dm-serif-display"],
    cuidado: "geometria pura pode parecer genérica de app",
    licenca: "OFL",
  }),
  F({
    id: "raleway", nome: "Raleway", categoria: "comercial",
    classe: "sans elegante de traço fino",
    personalidade: ["elegante", "fina", "leve"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "media",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["merriweather", "lora", "libre-baskerville", "marcellus"],
    cuidado: "w com traço característico — checar se combina com a marca",
    licenca: "OFL",
  }),

  // ── Esportivo / expressivo ────────────────────────────────
  F({
    id: "barlow-condensed", nome: "Barlow Condensed", categoria: "esportivo",
    classe: "grotesca condensada",
    personalidade: ["esportiva", "compacta", "energética"],
    expressividade: 3, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "media", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "display", "micro"],
    combina_com: ["barlow", "source-sans-3", "work-sans", "ibm-plex-sans"],
    cuidado: "condensada demais para corpo — títulos e dados curtos",
    licenca: "OFL",
  }),
  F({
    id: "bebas-neue", nome: "Bebas Neue", categoria: "esportivo",
    classe: "display condensada só-capitulares",
    personalidade: ["impacto", "poster", "atlética"],
    expressividade: 4, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "baixa", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["display", "titulo"],
    combina_com: ["montserrat", "source-sans-3", "archivo", "work-sans"],
    cuidado: "só caixa alta — proibida em corpo e microtipografia",
    licenca: "OFL",
  }),
  F({
    id: "oswald", nome: "Oswald", categoria: "esportivo",
    classe: "grotesca condensada",
    personalidade: ["forte", "direta", "editorial"],
    expressividade: 3, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "media", pesos_familia: [200, 300, 400, 500, 600, 700],
    italico: false, pesos_editor: [400, 500, 600, 700],
    papel_ideal: ["titulo", "display", "micro"],
    combina_com: ["merriweather", "lora", "source-sans-3", "montserrat"],
    cuidado: "condensada pede tracking generoso em caixa alta",
    licenca: "OFL",
  }),
  F({
    id: "anton", nome: "Anton", categoria: "esportivo",
    classe: "display ultra-negra",
    personalidade: ["impacto", "massa", "urbana"],
    expressividade: 5, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "baixa", pesos_familia: [400], italico: false,
    pesos_editor: [400], papel_ideal: ["display"],
    combina_com: ["work-sans", "source-sans-3", "archivo", "barlow"],
    cuidado: "um bloco de tinta — apenas manchetes curtas",
    licenca: "OFL",
  }),
  F({
    id: "roboto-condensed", nome: "Roboto Condensed", categoria: "esportivo",
    classe: "grotesca condensada neutra",
    personalidade: ["compacta", "informativa", "direta"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "media", pesos_familia: [100, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "micro"],
    combina_com: ["lora", "merriweather", "source-sans-3", "ibm-plex-sans"],
    cuidado: "neutra demais para carregar identidade sozinha",
    licenca: "OFL",
  }),
  F({
    id: "barlow", nome: "Barlow", categoria: "esportivo",
    classe: "grotesca arredondada",
    personalidade: ["urbana", "acessível", "esportiva"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["barlow-condensed", "merriweather", "lora", "anton"],
    cuidado: "par natural da própria versão condensada",
    licenca: "OFL",
  }),

  // ── Humano / acolhedor ────────────────────────────────────
  F({
    id: "nunito-sans", nome: "Nunito Sans", categoria: "acolhedor",
    classe: "sans humanista arredondada",
    personalidade: ["acolhedora", "simpática", "macia"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [200, 300, 400, 500, 600, 700, 800, 900, 1000],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["lora", "merriweather", "cormorant-garamond", "fraunces"],
    cuidado: "arredondada — errada para marcas sóbrias/premium frias",
    licenca: "OFL",
  }),
  F({
    id: "nunito", nome: "Nunito", categoria: "acolhedor",
    classe: "sans arredondada de terminais suaves",
    personalidade: ["fofa", "acolhedora", "infantil-leve"],
    expressividade: 3, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [200, 300, 400, 500, 600, 700, 800, 900, 1000],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto"],
    combina_com: ["lora", "merriweather", "source-sans-3"],
    cuidado: "terminais arredondados puxam para o infantil",
    licenca: "OFL",
  }),
  F({
    id: "mulish", nome: "Mulish", categoria: "acolhedor",
    classe: "sans humanista minimalista",
    personalidade: ["gentil", "leve", "minimalista", "calma"],
    expressividade: 1, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [200, 300, 400, 500, 600, 700, 800, 900, 1000],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto", "micro"],
    combina_com: ["marcellus", "cormorant-garamond", "lora", "fraunces", "syne"],
    cuidado: "discreta — precisa de parceira com voz ou de escala ousada",
    licenca: "OFL",
  }),
  F({
    id: "rubik", nome: "Rubik", categoria: "acolhedor",
    classe: "sans geométrica de cantos arredondados",
    personalidade: ["jovem", "amigável", "casual"],
    expressividade: 2, contraste_tracos: "baixo", x_altura: "alta",
    legibilidade_texto: "alta", pesos_familia: [300, 400, 500, 600, 700, 800, 900],
    italico: true, pesos_editor: [400, 500, 600, 700, 800],
    papel_ideal: ["titulo", "texto"],
    combina_com: ["lora", "merriweather", "playfair-display", "fraunces"],
    cuidado: "cantos arredondados marcam presença — dose com critério",
    licenca: "OFL",
  }),
];

const BY_ID = new Map(FONT_CATALOG.map((f) => [f.id, f]));
const BY_NAME = new Map(FONT_CATALOG.map((f) => [f.nome, f]));

export function fontSpec(nameOrId: string): FontSpec | null {
  return BY_NAME.get(nameOrId) ?? BY_ID.get(nameOrId) ?? null;
}

/** Nomes das famílias do catálogo = allowlist do editor (ART_FONTS). */
export const CATALOG_FONT_NAMES: readonly string[] = FONT_CATALOG.map((f) => f.nome);

/** Personalidades tipográficas reconhecidas pelo especialista. */
export const TYPO_PERSONALITIES = [
  "editorial", "sofisticada", "contemporânea", "institucional", "expressiva",
  "autoral", "minimalista", "comercial", "humanista", "tecnológica",
  "clássica", "delicada", "esportiva",
] as const;

export type TypoPersonality = (typeof TYPO_PERSONALITIES)[number];

/** Personalidades sugeridas por categoria (curadoria, não regra rígida). */
export const CAT_PERSONALITY: Record<FontCat, string[]> = {
  editorial: ["editorial", "sofisticada", "clássica", "delicada", "expressiva"],
  luxo: ["sofisticada", "clássica", "minimalista", "delicada"],
  moderno: ["contemporânea", "minimalista", "comercial", "humanista"],
  autoral: ["autoral", "expressiva", "contemporânea"],
  institucional: ["institucional", "clássica", "humanista"],
  comercial: ["comercial", "contemporânea", "minimalista"],
  esportivo: ["esportiva", "expressiva", "comercial"],
  acolhedor: ["humanista", "delicada", "contemporânea"],
};

/**
 * Digest compacto do catálogo para injetar no prompt do strategist —
 * uma linha por família com o essencial para a escolha fundamentada.
 * (~40 linhas ≈ 2k tokens; o JSON completo do catálogo ficaria grande.)
 */
export function catalogDigest(): string {
  return FONT_CATALOG.map((f) => {
    const parceiras = f.combina_com
      .map((id) => BY_ID.get(id)?.nome ?? id).slice(0, 4).join(", ");
    return [
      `${f.nome} [${f.categoria}/${f.classe}`,
      `pers: ${f.personalidade.join("+")} · expr ${f.expressividade}/5`,
      `contraste ${f.contraste_tracos} · x-alt ${f.x_altura} · leitura ${f.legibilidade_texto}`,
      `pesos editor: ${f.pesos_editor.join("/")}${f.italico ? " · itálico" : " · sem itálico"}`,
      `papéis: ${f.papel_ideal.join("/")}`,
      `harmoniza: ${parceiras}`,
      `cuidado: ${f.cuidado}]`,
    ].join(" · ");
  }).join("\n");
}

/** Famílias curadoriamente adequadas a uma personalidade tipográfica. */
export function familiesForPersonality(p: string): FontSpec[] {
  const norm = p.trim().toLowerCase();
  return FONT_CATALOG.filter((f) => CAT_PERSONALITY[f.categoria].includes(norm));
}

/** Extrai pesos numéricos de um campo "400-700" / "500" / "400,600". */
export function parseWeightRange(v: unknown): number[] {
  if (typeof v !== "string") return [];
  const nums = v.match(/\d{3}/g) ?? [];
  return nums.map(Number).filter((n) => n >= 100 && n <= 1000);
}
