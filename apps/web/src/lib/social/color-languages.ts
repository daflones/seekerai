// Biblioteca de conhecimento cromático — princípios de linguagens
// estéticas para ORIENTAR a curadoria do strategist. Não são presets:
// nenhum HEX entra aqui de propósito — injetar códigos de exemplo nos
// prompts induziria o modelo a reproduzi-los. Cada linguagem descreve
// RELAÇÕES (luminosidade, saturação, temperatura, contraste,
// protagonismo, neutros, destaques, riscos) que a IA interpreta.
//
// Não há associação linguagem↔nicho: a escolha deriva dos eixos de
// personalidade da marca (vibrante↔discreta, quente↔fria...).

export interface ColorLanguage {
  nome: string;
  /** relações estéticas — luminosidade/saturação/temperatura/contraste */
  relacoes: string;
  /** quem protagoniza + como neutros e destaques se comportam */
  hierarquia: string;
  /** erro típico a evitar nesta linguagem */
  risco: string;
}

export const COLOR_LANGUAGES: ColorLanguage[] = [
  { nome: "editorial sofisticada",
    relacoes: "luminosidade ampla (fundo quase claro × texto profundo), saturação contida-média, temperatura mista com um polo dominante",
    hierarquia: "neutros cromáticos sustentam; a cor de identidade aparece concentrada, não difusa",
    risco: "saturação média uniforme que vira 'pálido' sem intenção" },
  { nome: "orgânica",
    relacoes: "luminosidades médias-altas, saturação natural moderada, temperaturas quentes a neutras com ecos de matéria (terra, fibra, pedra)",
    hierarquia: "protagonista terroso ou vegetal; neutros quentes dominam a área; destaque opcional e contido",
    risco: "verde 'de pacote' brilhante que quebra a naturalidade" },
  { nome: "autoral",
    relacoes: "contraste deliberado de temperatura ou matiz, saturação escolhida a dedo — uma cor fora do lugar comum",
    hierarquia: "protagonista idiossincrático; o resto serve a ele; destaque pode ser ausente",
    risco: "excentricidade sem âncora — cores que não conversam" },
  { nome: "contemporânea",
    relacoes: "contraste de luminosidade alto, saturação média, temperatura fria-ou-neutra com acento quente pontual",
    hierarquia: "um escuro protagonista + claro de respiro + um acento; neutros frios ou cromáticos sutis",
    risco: "cair no cinza-azul corporativo genérico" },
  { nome: "vibrante controlada",
    relacoes: "UMA saturação alta protagonista; o resto saturação baixa-média; luminosidade ampla para respiro",
    hierarquia: "o vibrante é escasso e intencional (~10-20% da área); neutros absorvem a energia",
    risco: "duas cores saturadas competindo no mesmo plano — a falha do 'carnaval'" },
  { nome: "minimalista",
    relacoes: "poucas cores (2-4), luminosidade extrema, saturação quase nula fora da âncora",
    hierarquia: "a âncora é rara e preciosa; neutros acromáticos ou quase; destaque dispensável",
    risco: "despojamento que vira monotonia — falta de profundidade" },
  { nome: "institucional",
    relacoes: "luminosidade ampla, saturação baixa-média, temperatura fria ou neutra, contraste previsível e legível",
    hierarquia: "um escuro de autoridade + claro + um acento contido; destaques raros",
    risco: "azul-cinza de 'empresa qualquer' — ausência de identidade" },
  { nome: "luxo discreto",
    relacoes: "luminosidade tendendo a média-escura ou claro-luminoso, saturação baixa em tudo, temperatura quente-sutil",
    hierarquia: "neutros ricos (champanhe, grafite, taupe) protagonizam; metal/acento só como filete",
    risco: "dourado saturado ou preto-puro achatado — luxo de fachada" },
  { nome: "comercial expressiva",
    relacoes: "contraste agressivo de luminosidade e saturação; uma combinação 'improvável' que funciona",
    hierarquia: "par de impacto (escuro profundo × acento elétrico); neutros mínimos",
    risco: "o acento elétrico virando neon de template de app" },
  { nome: "retrô",
    relacoes: "saturações médias dessaturadas pelo tempo, temperaturas quentes dominantes, contrastes suaves",
    hierarquia: "dupla nostálgica coordenada; neutros envelhecidos (creme, marrom); destaque quente",
    risco: "cores 'anos 70' aplicadas sem coerência com a marca" },
  { nome: "artesanal",
    relacoes: "saturação orgânica desigual, temperatura quente, luminosidades médias, sensação de pigmento natural",
    hierarquia: "cor-raiz protagonista; neutros de fibra/papel; destaque de tinta ou esmalte",
    risco: "marrom-tudo — monocromia acidental de 'coisa rústica'" },
  { nome: "tecnológica",
    relacoes: "frio dominante, saturação seletiva, luminosidade ampla com escuros profundos",
    hierarquia: "escuro técnico + claro + um acento de sinal (não necessariamente azul)",
    risco: "o azul-elétrico/roxo-neon de 'startup genérica'" },
  { nome: "monocromática",
    relacoes: "um único matiz explorado em luminosidade e saturação; contraste interno",
    hierarquia: "a variação de LUMINOSIDADE cria a hierarquia; acento externo opcional e raro",
    risco: "degraus iguais de luminosidade — 'régua de tom' mecânica" },
  { nome: "experimental",
    relacoes: "relações inesperadas permitidas; ao menos um eixo com intenção clara sustentando o risco",
    hierarquia: "qualquer, desde que legível — a ousadia é a identidade",
    risco: "choque por choque sem sistema — nada se repete, nada se reconhece" },
  { nome: "natural",
    relacoes: "saturação média-baixa, temperatura neutra-quente, luminosidade de 'luz do dia' — nada artificial",
    hierarquia: "verdes/terras neutros; destaque de fruta ou flor no máximo",
    risco: "'verde saúde' de embalagem — natureza de propaganda" },
  { nome: "urbana",
    relacoes: "concreto × acento: base desaturada, um sinal saturado; contraste de luminosidade alto",
    hierarquia: "neutros duros (asfalto, concreto) + um acento de sinalização ou néon",
    risco: "preto-branco-amarelo de 'loja de skate' por padrão" },
];

/** Bloco compacto injetado no prompt — ~16 linguagens × 3 linhas. */
export const CHROMATIC_LIBRARY_PROMPT =
  "LINGUAGENS CROMÁTICAS (repertório — orientam, não são presets; escolha\n" +
  "a que serve aos eixos desta marca, ou compõe livre):\n" +
  COLOR_LANGUAGES.map((l) => `· ${l.nome}: ${l.relacoes}. ${l.hierarquia}. Risco: ${l.risco}.`).join("\n");

/** Critérios perceptuais (OKLCH) — o que a curadoria autoavalia. */
export const PERCEPTUAL_PROMPT = [
  "AUTOAVALIAÇÃO PERCEPTUAL antes de entregar cada proposta (pense em",
  "luminosidade/croma/matiz, não em RGB):",
  "· hierarquia cromática existe? (protagonismo claro — nem tudo grita)",
  "· há profundidade? (amplitude de luminosidade entre claro e escuro)",
  "· duas cores saturadas na mesma faixa de luminosidade COMPETEM —",
  "  é intenção declarada ou acidente?",
  "· neutros com croma alto são 'neutros' falsos — um fundo precisa",
  "  funcionar como fundo (escuro→luminosidade baixa, claro→alta)",
  "· um matiz só pode ser 'vibrante controlada' se o controle existe:",
  "  a área vibrante é escassa e cercada de respiro",
].join("\n");
