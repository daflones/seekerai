/* Acervo visual por nicho (Biblioteca Visual SeekerAI, 46 nichos).

   Imagens conceituais geradas para o nicho — NUNCA apresentadas como
   registro do estabelecimento (equipe, resultado, fachada real). Usos:
   - topo sem foto própria: o MOVIMENTO do nicho — hambúrguer em vista
     explodida; nos demais, o objeto principal no centro com os outros
     objetos estourando de trás dele (leque); restaurante estoura ervas,
     gotas e sal. Nicho com foto vertical alterna com a foto emoldurada;
   - foto de ambiente no "sobre" quando faltam fotos;
   - vitrine ao lado do título do cardápio/serviços e fachada 3D no contato;
   - recortes presos aos cantos da moldura quando o topo tem foto.
   Pessoas do acervo não entram (pareceriam a equipe do cliente).
   A foto real do cliente sempre tem prioridade.

   Arquivos em apps/web/public/acervo/<nicho>/ (WebP). O site-renderer
   (subdomínios) não serve o public/ do app, então a URL é absoluta. */

const BASE = (process.env.NEXT_PUBLIC_ACERVO_BASE ?? "https://seekerai.com.br").replace(/\/$/, "") + "/acervo";

export interface AcervoKit {
  nicho: string;
  label: string;
  /** Foto vertical (~940×1670), quando o nicho tem: topo emoldurado, nunca tela cheia. */
  hero?: string;
  /** Foto de ambiente (768×512): imagem de apoio da seção "sobre". */
  ambiente: string;
  /** Movimento do topo sem foto própria. */
  motion: "explode" | "burst";
  /** Vista explodida: camadas de baixo pra cima. */
  camadas?: Camada[];
  /** Leque: objeto principal e os que estouram de trás dele. */
  main?: string;
  sats: string[];
  /** Efeitos que estouram mais longe (ervas, gotas, sal…). */
  fx: string[];
  /** Recortes presos aos cantos da moldura do topo com foto. */
  pins: string[];
  /** Recorte de vitrine ao lado do título do cardápio/serviços. */
  vitrine: string;
  /** Fachada 3D em miniatura — ilustração, não a fachada real. */
  fachada: string;
}

/** Camada da vista explodida. w = largura (% do palco); y0 = centro
    montado e y1 = centro explodido (% da altura); r = giro final (graus). */
export interface Camada { src: string; w: number; y0: number; y1: number; r: number }

const u = (nicho: string, f: string) => `${BASE}/${nicho}/${f}.webp`;

/** [rótulo, paleta típica, tem foto vertical, principal, satélites, efeitos, categoria]
    Ordem = ordem de casamento: os específicos antes dos amplos. */
type Def = [string, string, boolean, string, string[], string[], RegExp];
const NICHOS: Record<string, Def> = {
  "estetica-automotiva": ["Estética automotiva", "carbono", false, "roda-polida", ["politriz", "frasco-de-coating-neutro", "panos-microfibra"], [], /est[eé]tica automotiva|detalhamento|polimento|vitrifica|insulfilm|funilaria/],
  "clinicas-veterinarias": ["Clínica veterinária", "pet", false, "cao-golden-retriever", ["estetoscopio-veterinario", "caixa-de-transporte", "termometro-veterinario"], [], /veterin/],
  "pizzarias": ["Pizzaria", "trattoria", true, "pizza-napolitana-queijo-derretido", ["tomates-cereja", "folhas-manjericao", "pepperoni-rodelas", "cogumelos"], [], /pizza/],
  "padarias": ["Padaria", "padaria", false, "pao-artesanal", ["croissant", "cesta-de-paes", "folhado-de-chocolate"], [], /padaria|panifica|confeitaria|doceria|bakery|p[aã]es/],
  "cafeterias": ["Cafeteria", "cafe", true, "cafe-com-arte-latte", ["moedor-com-graos", "porta-filtro-espresso", "cafe-gelado"], [], /cafeteria|caf[eé]\b|coffee|cafe\b/],
  "acougues": ["Açougue", "acougue", false, "bife-ancho", ["espetinhos", "linguicas", "faca-de-acougue"], [], /a[cç]ougue|casa de carnes|boutique de carnes|frios|peixaria/],
  "buffets-e-eventos": ["Buffet e eventos", "eventos", false, "bolo-de-festa", ["arranjo-floral-de-mesa", "rechaud-buffet", "guardanapo-e-talheres"], [], /buffet|festa|evento|cerimonial|catering|banquete|recep/],
  "mercados-e-mercearias": ["Mercado e mercearia", "mercado", false, "cesta-de-hortifruti", ["frutas", "sacola-de-mercado", "caixa-de-leite-neutra"], [], /mercad|mercearia|hortifruti|atacad|emp[oó]rio|conveni/],
  "restaurantes": ["Restaurante", "trattoria", true, "bife-com-acompanhamentos", [], ["ervas-voando", "folhas-de-manjericao-dispersas", "gotas-de-azeite", "pimenta-moida", "sal-grosso", "molho-de-tomate-splash"], /restaurante|churrascaria|sushi|cantina|comida|marmit|bistr|cozinha|gastronom|self.service/],
  "estudios-de-tatuagem": ["Estúdio de tatuagem", "tattoo", true, "kit-de-tatuagem-premium", ["maquina-de-tatuagem", "tinta-e-batoques", "caderno-de-desenhos"], [], /tatua|tattoo|piercing/],
  "barbearias": ["Barbearia", "barbearia", true, "conjunto-premium-de-corte", ["navalha-e-pincel", "maquina-de-corte", "poste-barber-pole"], [], /barbearia|barber|barbeiro/],
  "clinicas-de-estetica": ["Clínica de estética", "beleza", true, "serum-conta-gotas", ["massageador-facial-jade", "aparelho-facial", "toalha-e-tigela-spa"], [], /est[eé]tica (facial|corporal|avan)|cl[ií]nica de est[eé]tica|harmoniza|skin|spa\b|massag|depila|lash|sobrancelha|est[eé]tica$/],
  "saloes-de-beleza": ["Salão de beleza", "beleza", true, "secador-profissional", ["escova-redonda", "tesoura-e-pente", "tigela-e-pincel-de-tintura"], [], /sal[aã]o|cabelei|cabelo|beleza|manicure|nail|maquiag|cosm[eé]t/],
  "clinicas-odontologicas": ["Clínica odontológica", "clinica", false, "modelo-anatomico-dental", ["escova-eletrica", "espelho-odontologico", "modelo-com-alinhador"], [], /odonto|dentista|dental|ortodon|implante/],
  "nutricionistas": ["Nutricionista", "clinica", false, "bowl-equilibrado", ["abacate-frutas-e-castanhas", "balanca-de-cozinha", "prancheta"], [], /nutri/],
  "psicologos": ["Psicólogo", "clinica", false, "poltrona-de-consulta", ["planta-de-mesa", "caderno-e-caneta", "caixa-de-lencos"], [], /psic[oó]|terapia|terapeuta|psiquiat/],
  "studios-de-pilates": ["Studio de pilates", "studio", false, "reformer-pilates", ["bola-de-exercicio", "anel-pilates", "tapete-enrolado"], [], /pilates|yoga|ioga|fisioterap/],
  "personal-trainers": ["Personal trainer", "studio", false, "halter-ajustavel", ["cronometro", "faixas-elasticas", "garrafa-fitness"], [], /personal|treinador|funcional/],
  "academias": ["Academia", "studio", false, "halteres", ["kettlebell", "barra-com-anilhas", "esteira"], [], /academia|crossfit|fitness|gym|muscula|luta|dan[cç]a/],
  "farmacias": ["Farmácia", "farmacia", false, "tubo-dermocosmetico-neutro", ["cartela-de-comprimidos-sem-marca", "frasco-sem-marca", "termometro-digital"], [], /farm[aá]cia|drogaria|manipula/],
  "oticas": ["Ótica", "otica", false, "oculos-de-grau", ["oculos-escuros", "estojo-e-pano", "expositor-de-oculos"], [], /[oó]tica|optica|[oó]culos/],
  "pet-shops": ["Pet shop", "pet", false, "tigela-com-racao", ["peitoral-e-guia", "brinquedo-pet", "arranhador"], [], /\bpet\b|petshop|banho e tosa|ra[cç][aã]o/],
  "advocacia": ["Advocacia", "corporativo", false, "balanca-da-justica", ["martelo-juridico", "livros-juridicos", "maleta-executiva"], [], /advoca|advogad|jur[ií]dic/],
  "escritorios-de-contabilidade": ["Escritório de contabilidade", "corporativo", false, "notebook-planilha", ["calculadora", "pasta-e-documentos", "livro-de-contabilidade"], [], /cont[aá]b|contador|fiscal|seguro|escrit[oó]rio/],
  "agencias-de-viagem": ["Agência de viagem", "viagem", false, "mala-de-viagem", ["globo", "passaporte-neutro", "camera-compacta"], [], /viage|turismo|passeio|interc[aâ]mbio/],
  "arquitetura-e-interiores": ["Arquitetura e interiores", "arquitetura", false, "maquete-residencial", ["poltrona-designer", "amostras-de-materiais", "regua-e-lapis"], [], /arquitet|interiores|paisag/],
  "imobiliarias": ["Imobiliária", "imobiliaria", false, "miniatura-de-casa", ["chave-de-imovel", "planta-arquitetonica", "caixa-de-mudanca"], [], /imobili|corretor|im[oó]veis/],
  "assistencia-tecnica-de-celular": ["Assistência técnica de celular", "assistencia", false, "smartphone-desmontado", ["tela-e-bateria", "kit-chaves-de-precisao", "estacao-de-solda"], [], /celular|smartphone|assist[eê]ncia t[eé]cnica|conserto/],
  "informatica-e-eletronicos": ["Informática e eletrônicos", "assistencia", false, "notebook-moderno", ["headset-gamer", "placa-de-video", "teclado-mecanico"], [], /inform[aá]tica|eletr[oô]nic|computador|games?\b|gamer/],
  "autoescolas": ["Autoescola", "educacao", false, "carro-de-autoescola-neutro", ["volante", "cone-de-transito", "chave-de-carro"], [], /auto.?escola|habilita|condutor|cfc/],
  "escolas-de-idiomas": ["Escola de idiomas", "educacao", false, "livros-de-idiomas", ["cartoes-de-conversacao", "headset-e-caderno", "microfone"], [], /idioma|ingl[eê]s|espanhol|l[ií]nguas/],
  "cursos-profissionalizantes": ["Curso profissionalizante", "educacao", false, "kit-ferramentas", ["capacete-e-oculos-de-protecao", "certificado-enrolado", "notebook-e-caderno"], [], /curso|profissionaliz|t[eé]cnico|capacita/],
  "escolas-particulares": ["Escola particular", "educacao", false, "mochila-escolar", ["globo-escolar", "pilha-de-livros", "caderno-e-lapis"], [], /escola|col[eé]gio|educa[cç][aã]o infantil|ber[cç][aá]rio|refor[cç]o/],
  "borracharias": ["Borracharia", "auto", false, "pneu-automotivo", ["medidor-de-pressao", "pesos-balanceamento", "desmontadora-de-pneus"], [], /borracharia|pneu|alinhamento|balanceamento/],
  "lava-jatos": ["Lava-jato", "auto", false, "lavadora-de-pressao", ["canhao-de-espuma", "balde-com-espuma", "esponja-e-pano"], [], /lava.?jato|lava.?car|lavagem/],
  "oficinas-mecanicas": ["Oficina mecânica", "auto", false, "motor-de-carro", ["kit-chaves-e-soquetes", "macaco-hidraulico", "carrinho-de-ferramentas"], [], /oficina|mec[aâ]nic|autocenter|suspens|auto pe[cç]as/],
  "floriculturas": ["Floricultura", "flora", false, "buque-de-rosas", ["orquidea-branca", "girassol", "vaso-com-flores"], [], /flor|jardim/],
  "joalherias": ["Joalheria", "varejo", false, "anel-com-pedra", ["colar-de-perolas", "par-de-brincos", "caixa-de-joias-aberta"], [], /joalh|joia|j[oó]ia|semijoia|bijou|relojoaria/],
  "lojas-de-calcados": ["Loja de calçados", "varejo", false, "tenis-branco", ["sapato-de-salto", "mocassim", "caixa-de-sapatos"], [], /cal[cç]ado|sapat|t[eê]nis/],
  "lojas-de-roupas": ["Loja de roupas", "varejo", false, "jaqueta-em-cabide", ["sueter-dobrado", "jeans-dobrado", "bolsa-de-couro"], [], /roupa|moda|boutique|vestu|confec|brech/],
  "moveis-e-decoracao": ["Móveis e decoração", "varejo", false, "poltrona", ["minimalista-luminaria-de-piso", "vaso-decorativo", "mesa-lateral"], [], /m[oó]veis|decora|colch/],
  "pintura-e-acabamento": ["Pintura e acabamento", "construcao", false, "lata-de-tinta-neutra", ["rolo-e-bandeja", "pincel-de-pintura", "leque-de-cores"], [], /pintura|pintor|acabamento|textura/],
  "eletrica-e-hidraulica": ["Elétrica e hidráulica", "construcao", false, "multimetro", ["tomada-e-cabo", "conexoes-de-cobre", "chave-de-grifo"], [], /el[eé]tric|hidr[aá]ul|encanad|ar condicionado|refrigera/],
  "construcao-e-reformas": ["Construção e reformas", "construcao", false, "capacete-de-obra", ["pilha-de-tijolos", "furadeira", "trena"], [], /constru|reforma|pedreiro|gesso|drywall|serralher|marcenaria|material de constru/],
  "hoteis-e-pousadas": ["Hotel e pousada", "hotel", false, "bandeja-de-cafe-da-manha", ["roupao-branco", "cartao-chave-de-hotel", "mala-com-etiqueta"], [], /hotel|pousada|hostel|hospeda|chal[eé]|resort/],

};

const HAMBURGUER: AcervoKit = {
  nicho: "hamburguerias", label: "Hamburgueria", hero: u("hamburguerias", "hero"), ambiente: u("hamburguerias", "ambiente"),
  motion: "explode", sats: [], fx: [],
  camadas: ([
    ["pao-base", 50, 60, 87, 0], ["carne", 51, 57, 73, -3], ["queijo", 47, 54.5, 62.5, 4],
    ["cebola", 38, 53, 53, -6], ["picles", 34, 52, 45.5, 8], ["tomate", 42, 50.5, 34.5, -4],
    ["alface", 53, 49, 25, 3], ["pao-topo", 51, 44, 10, -2],
  ] as const).map(([f, w, y0, y1, r]) => ({ src: u("hamburguerias", f), w, y0, y1, r })),
  pins: [u("hamburguerias", "alface"), u("hamburguerias", "tomate")],
  vitrine: u("hamburguerias", "batata"), fachada: u("hamburguerias", "fachada"),
};
const HAMBURGUER_RX = /hamb[uú]rgu|burger|lanchonete|smash/;

function kit(nicho: string): AcervoKit {
  if (nicho === "hamburguerias") return HAMBURGUER;
  const [label, , premium, main, sats, fx] = NICHOS[nicho];
  const s = sats.map((f) => u(nicho, f));
  const e = fx.map((f) => u(nicho, f));
  return {
    nicho, label, hero: premium ? u(nicho, "hero") : undefined, ambiente: u(nicho, "ambiente"),
    motion: "burst", main: u(nicho, main), sats: s, fx: e,
    pins: (s.length ? s : e).slice(0, 2), vitrine: s[s.length - 1] ?? u(nicho, main), fachada: u(nicho, "fachada"),
  };
}

/** Todos os nichos do acervo (prévias e testes). */
export const ACERVO_NICHOS = ["hamburguerias", ...Object.keys(NICHOS)];

/** Paleta → nicho, só quando a paleta é de um nicho só (sem categoria que
    case). Paleta ampla (clínica, varejo, educação…) sem categoria fica sem
    acervo: melhor nenhum objeto do que o objeto errado. */
const POR_PALETA: Record<string, string> = {
  barbearia: "barbearias", beleza: "saloes-de-beleza", tattoo: "estudios-de-tatuagem", trattoria: "restaurantes",
  cafe: "cafeterias", padaria: "padarias", acougue: "acougues", mercado: "mercados-e-mercearias", farmacia: "farmacias",
  otica: "oticas", studio: "academias", pet: "pet-shops", flora: "floriculturas", hotel: "hoteis-e-pousadas",
  eventos: "buffets-e-eventos", carbono: "estetica-automotiva", auto: "oficinas-mecanicas", assistencia: "assistencia-tecnica-de-celular",
  construcao: "construcao-e-reformas", arquitetura: "arquitetura-e-interiores", imobiliaria: "imobiliarias", viagem: "agencias-de-viagem",
};

/** Kit do acervo para o negócio: pela categoria do lead e, sem ela, pela paleta do site. */
export function acervoFor(paleta: string | null | undefined, categoria?: string | null): AcervoKit | null {
  const c = (categoria ?? "").toLowerCase();
  if (c) {
    if (HAMBURGUER_RX.test(c)) return HAMBURGUER;
    for (const [n, d] of Object.entries(NICHOS)) if (d[6].test(c)) return kit(n);
  }
  const n = POR_PALETA[paleta ?? ""];
  return n ? kit(n) : null;
}

/** Kit de um nicho pelo nome da pasta (prévias). */
export const acervoKit = (nicho: string): AcervoKit | null => (nicho === "hamburguerias" || NICHOS[nicho] ? kit(nicho) : null);

/** Ícones do acervo (pintados na cor da direção via CSS mask). */
export const ACERVO_ICON = (name: string) => `${BASE}/icones/${name}.webp`;
