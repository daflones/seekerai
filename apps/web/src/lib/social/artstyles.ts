// Biblioteca de linguagens visuais e doutrinas de direção de arte do
// Social Studio. Princípios criativos (não templates): o diretor de arte
// escolhe e combina livremente conforme nicho, Brand Kit e objetivo.

export interface VisualLanguage {
  nome: string;
  essencia: string;
  composicao: string;
  tipografia: string;
  fotografia: string;
  quando: string; // nichos/objetivos que combinam
}

export const VISUAL_LANGUAGES: VisualLanguage[] = [
  { nome: "editorial premium", essencia: "hierarquia de revista, margens generosas, refinamento",
    composicao: "grid editorial, respiro lateral, assimetria controlada, uma imagem protagonista",
    tipografia: "serifada expressiva no título + sans limpa no apoio; contraste de escala 4-6x",
    fotografia: "macro ou plano fechado, luz direcional, fundo limpo, textura visível",
    quando: "gastronomia, moda, beleza, serviços premium, posicionamento de autoridade" },
  { nome: "minimalista", essencia: "uma ideia só, espaço negativo como elemento de design",
    composicao: "1 elemento protagonista + 1 frase; nada decorativo",
    tipografia: "uma família, peso único ou 2 pesos; tracking aberto; tamanho médio",
    fotografia: "fundo neutro, luz suave e homogênea, objeto isolado",
    quando: "marcas sofisticadas, produto único, mensagem institucional" },
  { nome: "cinematográfico", essencia: "frame de filme — atmosfera e narrativa",
    composicao: "enquadramento widescreen mental, letterbox implícito, profundidade em planos",
    tipografia: "discreta, canto ou centro inferior; serifada ou grotesca fina",
    fotografia: "luz dura direcional ou golden hour, contraste alto, grain leve, mood",
    quando: "experiência, ambiente, hotelaria, restaurantes à noite, lifestyle" },
  { nome: "comercial expressivo", essencia: "clareza de varejo com acabamento de agência",
    composicao: "hierarquia clara oferta→produto→CTA, energia por cor e escala",
    tipografia: "sans pesada condensada, escala agressiva, caixa alta pontual",
    fotografia: "produto herói iluminado, cor saturada controlada",
    quando: "promoção real autorizada, lançamento, chamada de agenda" },
  { nome: "tipográfico", essencia: "a letra é a imagem",
    composicao: "tipografia ocupa 50%+ do canvas; imagem ausente ou pontual",
    tipografia: "display autoral, kerning customizado, texturas e cortes na letra",
    fotografia: "secundária ou nenhuma; quando presente, vira textura",
    quando: "frases de impacto, quotes, campanhas conceituais" },
  { nome: "conceitual", essencia: "metáfora visual — a ideia antes do produto",
    composicao: "elementos inesperados justapostos, leitura em 2 tempos",
    tipografia: "mínima, complementar ao conceito",
    fotografia: "estilizada, surrealismo controlado ou composição de objetos",
    quando: "diferenciação de marca, temas abstratos (sabor, cuidado, tradição)" },
  { nome: "autoral", essencia: "assinatura criativa única — ilustração e elementos desenhados",
    composicao: "formas orgânicas, overlays ilustrados, composição assimétrica",
    tipografia: "manuscrita pontual + sans moderna; nunca só manuscrita",
    fotografia: "integrada com ilustração; pode ser substituída por arte própria",
    quando: "marcas jovens, cafés, beach vibes, comunidade" },
  { nome: "fotográfico", essencia: "a foto é a peça — texto quase invisível",
    composicao: "foto full-bleed, texto em overlay mínimo em zona segura",
    tipografia: "pequena, elegante, alta legibilidade sobre imagem",
    fotografia: "qualidade editorial obrigatória; enquadramento e luz impecáveis",
    quando: "produto fotogênico, portfólio, destino, gastronomia visual" },
  { nome: "luxo", essencia: "restrição máxima — menos é status",
    composicao: "muito espaço vazio, elemento único central ou terço, dourado/preto/neutro",
    tipografia: "serifada fina ou sans ultrafina, tracking largo, caixa alta espaçada",
    fotografia: "low-key, luz especular, preto profundo, material nobre visível",
    quando: "joalheria, clínicas premium, vinhos, serviços high-ticket" },
  { nome: "modernista", essencia: "geometria e cor — design gráfico como conteúdo",
    composicao: "formas geométricas construtivas, cor plana, grade rígida",
    tipografia: "geométrica ou grotesca; alinhamentos rígidos",
    fotografia: "opcional; quando presente, recortada em forma geométrica",
    quando: "marca jovem/urbana, serviços digitais, arquitetura" },
  { nome: "colagem", essencia: "múltiplas imagens como narrativa",
    composicao: "recortes justapostos, molduras irregulares, camadas de papel",
    tipografia: "eclética controlada — 2 famílias no máximo",
    fotografia: "múltiplas fotos recortadas; tratamento unificador (cor/grão)",
    quando: "bastidores, mix de produtos, retrospectiva, pluralidade" },
  { nome: "maximalista controlado", essencia: "abundância com ordem — riqueza sem caos",
    composicao: "camadas densas com hierarquia clara, paleta limitada a 3-4 cores",
    tipografia: "contraste de estilos dentro de sistema; escala variada",
    fotografia: "rica, texturas sobrepostas, padrões",
    quando: "festa, cultura popular, gastronomia abundante, nichos vibrantes" },
  { nome: "institucional", essencia: "credibilidade e clareza",
    composicao: "simétrico ou em blocos estáveis, logo presente, cores de marca",
    tipografia: "a família do Brand Kit, hierarquia conservadora",
    fotografia: "ambiente real/ilustrado limpo, pessoas naturais",
    quando: "comunicados, cultura da marca, datas institucionais" },
  { nome: "experimental", essencia: "quebra de convenção — gerar lembrança",
    composicao: "regras dobradas: rotação, recorte radical, glitch controlado",
    tipografia: "disposta de forma inesperada (curva, vertical, sobreposta)",
    fotografia: "não-convencional: flash direto, ângulo extremo, dupla exposição",
    quando: "marcas disruptivas, lançamentos ousados, público jovem" },
];

// Afinidade nicho → linguagens sugeridas (o AD escolhe além desta lista).
export const NICHE_AFFINITY: Record<string, string[]> = {
  gastronomia: ["editorial premium", "fotográfico", "cinematográfico", "conceitual", "maximalista controlado"],
  praia_tropical: ["autoral", "fotográfico", "editorial premium", "cinematográfico"],
  beleza_estetica: ["luxo", "editorial premium", "minimalista", "fotográfico"],
  saude_clinica: ["institucional", "minimalista", "editorial premium"],
  moda_varejo: ["editorial premium", "experimental", "tipográfico", "colagem"],
  servicos_locais: ["institucional", "comercial expressivo", "modernista"],
  casa_decoracao: ["fotográfico", "editorial premium", "minimalista"],
  fitness: ["comercial expressivo", "experimental", "tipográfico"],
};

// ── Doutrinas compartilhadas (injetadas nos prompts) ──────────

/** Densidade textual — a quantidade é decisão da direção, não uma regra. */
export const TEXT_DENSITY_DOCTRINE = [
  "DENSIDADE TEXTUAL: separe mensagem principal / apoio / CTA / informações",
  "comerciais / legenda. A QUANTIDADE de texto na arte é uma decisão",
  "estratégica da direção — campanha promocional pode pedir título, apoio e",
  "CTA; peça institucional pode viver de uma frase; arte de produto pode",
  "não ter texto. O que NÃO se faz: forçar todos os blocos por padrão, nem",
  "esvaziar toda arte por minimalismo. Informações comerciais detalhadas",
  "(horários, condições, lista de serviços) vivem na legenda — mas textos",
  "que vendem a ideia ficam na arte, com hierarquia tipográfica real.",
].join("\n");

/** Elementos com aparência de interface — proibidos. */
export const ANTI_UI_RULES = [
  "PROIBIDO aparência de interface: botões 3D, botões arredondados genéricos,",
  "cards, caixas de UI, pills clicáveis com cara de app, selos promocionais",
  "sem função, sombras artificiais pesadas, retângulos só para preencher",
  "espaço, molduras de device/mockup. CTA quando necessário deve ser",
  "integrado artisticamente (tipografia, carimbo discreto, elemento da",
  "marca) — nunca um 'botão de app'. O resultado é uma CAMPANHA, não uma tela.",
].join("\n");

/** Veracidade comercial — não inventar a realidade do estabelecimento. */
export const VERACITY_RULES = [
  "VERACIDADE: proibido inventar fachada, produtos, pratos, promoções,",
  "preços, ambientes, logotipo, eventos ou características de serviço.",
  "Com referências reais: respeite a permissão de cada uma (protegida =",
  "inalterada). Sem referências: prefira composição gráfica/editorial ou",
  "cenário conceitual — NUNCA apresente cena inventada como foto real do",
  "estabelecimento. A arte comunica só os textos exatos da copy, em pt-BR.",
].join("\n");

/** Pistas de tipografia para o briefing. */
export const TYPO_DIRECTION = [
  "TIPOGRAFIA: dê direção real — personalidade da família (não só nome),",
  "contraste entre título e apoio (serifada×sans, peso×peso), hierarquia",
  "de escala, caixa, tracking (aberto para luxo, fechado para densidade),",
  "entrelinhas, alinhamento intencional, integração com a foto (letra",
  "atrás/à frente, respiro na zona da foto), espaço negativo como respiro",
  "tipográfico. Nunca a mesma fonte e peso para todos os textos.",
].join("\n");

/** Pistas de fotografia para o briefing. */
export const PHOTO_DIRECTION = [
  "FOTOGRAFIA: defina enquadramento, distância focal sugerida (macro 100mm,",
  "normal 50mm, grande-angular 24mm...), perspectiva (aéreo, olho-a-olho,",
  "contraplongée), profundidade de campo, iluminação (dura/suave, direção,",
  "hora do dia), temperatura de cor, textura, atmosfera, tratamento",
  "(filme, clean, matte), posição do produto/sujeito, ponto focal e a",
  "relação foto↔elementos gráficos. A foto carrega a mensagem — não é preenchimento.",
].join("\n");

/** Realismo fotográfico — direção de fotógrafo publicitário, não render. */
export const PHOTO_REALISM = [
  "FOTOGRAFIA ULTRARREALISTA (quando houver foto): aparência de fotografia",
  "produzida por fotógrafo publicitário especializado. Iluminação",
  "fisicamente plausível e JUSTIFICADA pelo cenário (nunca pôr do sol",
  "dourado obrigatório), sombras naturais, reflexos coerentes, texturas",
  "autênticas, profundidade de campo realista, temperatura de cor correta.",
  "PROIBIDO: saturação excessiva, HDR forçado, aparência plástica, pele",
  "artificial, alimentos com textura irreal, cenário excessivamente",
  "perfeito, pessoas artificiais, iluminação fantasiosa sem justificativa,",
  "cara de render 3D quando o objetivo é fotografia.",
].join("\n");

// ── v3 — refinamento avançado ────────────────────────────────

/** Tipografia de diretor de arte experiente — prioridade crítica. */
export const TYPO_PRO_DOCTRINE = [
  "TIPOGRAFIA PROFISSIONAL (prioridade crítica): trabalhe como diretor de",
  "arte editorial — contraste entre famílias (ex.: serifada expressiva ×",
  "sans neutra), hierarquia de escala, peso, tracking (aberto para caixa",
  "alta/luxo), kerning, entrelinhas generosas, grid editorial com margens",
  "e alinhamentos intencionais, espaço negativo como respiro. POR PADRÃO",
  "SEM efeitos: nada de sombra, contorno, glow, neon, 3D ou gradiente no",
  "texto — só quando houver justificativa artística real e coerente com o",
  "nicho. Cor do texto escolhida por contraste, legibilidade e harmonia —",
  "NÃO pinte as letras com a cor vibrante da paleta só porque ela existe",
  "no kit; uma ÚNICA palavra de acento na cor da marca, quando o conceito",
  "justificar, é uso legítimo. Neutros e tons da foto são a base;",
  "evite título",
  "gigante em caixa alta ocupando a imagem sem necessidade. Integre",
  "tipografia e fotografia (letra respirando na zona calma da foto).",
].join("\n");

/** Clean ≠ vazio — acabamento e intenção, não minimalismo forçado. */
export const DESIGN_DOCTRINE = [
  "DESIGN CLEAN E AUTORAL: clean significa organização, acabamento e",
  "equilíbrio — NÃO vazio nem minimalismo obrigatório. A arte pode usar",
  "recortes fotográficos, colagens editoriais, texturas, composição",
  "assimétrica, tipografia expressiva, formas gráficas, molduras, planos",
  "sobrepostos — mas todo recurso precisa de INTENÇÃO: cada elemento",
  "deve ter função na ideia. PROIBIDO decoração aleatória: círculos,",
  "selos, conchas, linhas, ícones ou botões só para preencher espaço;",
  "PROIBIDO inventar selos de oferta/promoção que o estabelecimento",
  "não informou.",
].join("\n");

/** Arquitetura da peça — tudo conectado por uma estrutura projetada. */
export const PIECE_ARCHITECTURE = [
  "ARQUITETURA DA PEÇA: projete a estrutura — nunca estacione blocos",
  "independentes sobre a foto. Uma peça profissional é CONSTRUÍDA:",
  "- ASSINATURA DA MARCA: quando não houver arquivo de logo real a",
  "  aplicar, o nome da marca pode virar assinatura tipográfica — o nome",
  "  composto na tipografia da identidade, com um detalhe pequeno da",
  "  marca (filete, ponto de acento, elemento simples do símbolo).",
  "  Nunca invente um símbolo/logo novo e não omita a marca por completo",
  "  quando a peça pede identificação;",
  "- HEADLINE-HERÓI: escala editorial de verdade, com tratamento",
  "  diferenciado DENTRO da frase — palavra-chave em itálico, família",
  "  contrastante ou cor de acento da marca — e quebras de linha com",
  "  ritmo intencional, não apenas a frase digitada;",
  "- ZONAS PROJETADAS: a leitura nasce de estrutura — zona calma da",
  "  foto, campo de cor ou BANDA GRÁFICA em cor da identidade (painel",
  "  com borda reta ou orgânica) que ancora a composição e recebe CTA e",
  "  informações secundárias. CTA mora nessa estrutura — nunca texto",
  "  solto sobre área poluída da foto nem pill/botão flutuante;",
  "- FOTO COMO PLANO: a foto sangra até as bordas com a tipografia",
  "  respirando na zona calma, ou é recortada dentro da estrutura",
  "  gráfica — nunca uma 'janela de foto' com textos pendurados acima e",
  "  abaixo em espaços sobrando;",
  "- ACABAMENTO: 1-2 detalhes finos com função (filete, ponto de acento,",
  "  pequena marca da identidade) — não enfeite aleatório.",
  "A ordem vertical marca→headline→foto→CTA só é template quando os",
  "blocos são independentes; conectados por uma estrutura gráfica da",
  "marca, é composição profissional.",
].join("\n");

/** Paleta como sistema — proporções e combinações, não "usar tudo". */
export const PALETTE_DOCTRINE = [
  "PALETA INTELIGENTE: o Brand Kit define um SISTEMA, não uma receita.",
  "Não use todas as cores em cada arte — escolha a combinação adequada",
  "ao conceito (ex.: neutra clara dominante + escura no texto + destaque",
  "só no acento). Respeite proporções (dominante/secundária/acento).",
  "Nunca combine várias cores saturadas na mesma peça sem justificativa.",
  "Cores identificadas da marca têm prioridade; cores propostas pelo kit",
  "sofisticam a aplicação, não substituem a identidade.",
].join("\n");

/** Hierarquia de prioridade das referências enviadas. */
export const REF_PRIORITY_DOCTRINE = [
  "PRIORIDADE DAS REFERÊNCIAS (ordem absoluta):",
  "1) instruções explícitas do usuário;",
  "2) imagens enviadas MANUALMENTE para esta criação (REF#) — produto",
  "   enviado como referência principal DEVE ser o protagonista;",
  "3) recursos aprovados/obrigatórios do Brand Kit (logo real);",
  "4) fotos coletadas do Instagram (IG#) — complementam: ambiente,",
  "   iluminação, identidade, produtos secundários, atmosfera;",
  "5) elementos gerados por IA.",
  "NUNCA substitua a referência manual principal por uma foto do",
  "Instagram só porque existe. Respeite a permissão de cada imagem.",
].join("\n");

/** Direção humanizada — pessoas reais, gestos e interações naturais. */
export const HUMAN_DOCTRINE = [
  "PRESENÇA HUMANA (quando o conceito pedir): pessoas transmitem experiência,",
  "desejo e confiança — demonstre o produto/serviço EM USO: mãos servindo",
  "um prato, cliente experimentando uma peça, profissional atendendo,",
  "equipamento em operação. Humanização não exige corpo inteiro: mãos,",
  "gestos, silhuetas, primeira pessoa e bastidores também humanizam.",
  "NATURALIDADE OBRIGATÓRIA: anatomia correta, mãos com 5 dedos plausíveis,",
  "pele com textura real, expressões espontâneas, posturas críveis, roupa",
  "com caimento físico, luz da cena coerente nas pessoas. PROIBIDO: pele",
  "plástica, sorriso de catálogo, manequim, mãos deformadas, olhar vazio,",
  "cena de banco de imagens. Pessoas fictícias são REPRESENTAÇÃO",
  "PUBLICITÁRIA — nunca as apresente como funcionários/clientes reais,",
  "não fabrique depoimentos nem resultados de tratamento.",
  "Nem toda arte pede gente: produto protagonista, institucional gráfico",
  "e tipográfico continuam válidos — humanizar é decisão do conceito.",
].join("\n");

/** Estilos criativos por nicho — possibilidades, não templates. */
export const NICHE_STYLES: Record<string, string> = {
  gastronomia: "fotografia gastronômica editorial, composição sensorial, branding contemporâneo, tipografia sofisticada",
  restaurante: "fotografia gastronômica editorial, composição sensorial, branding contemporâneo",
  praia: "atmosfera natural sem clichê de pôr do sol, luz real do local, leveza editorial",
  moda: "composição de revista, recortes de modelos, grids modernos, direção tipográfica expressiva",
  estetica: "fotografia natural refinada, espaços negativos, texturas delicadas, comunicação elegante",
  beleza: "fotografia natural refinada, espaços negativos, comunicação elegante",
  barbearia: "fotografia documental, identidade gráfica contemporânea, contrastes bem trabalhados",
  academia: "composição dinâmica, tipografia expressiva, energia, movimento, força visual",
  fitness: "composição dinâmica, tipografia expressiva, energia e movimento",
  imobiliaria: "fotografia arquitetônica, organização editorial, linhas precisas, comunicação profissional",
  advocacia: "editorial sobrio, sobriedade elegante, tipografia clássica, credibilidade",
  saude: "clareza institucional com acolhimento, fotografia natural, organização",
};

/** Afinidade criativa do nicho (possibilidades, não template fixo). */
export function nicheStyleHint(nicho: string): string {
  const n = nicho.toLowerCase();
  const key = Object.keys(NICHE_STYLES).find((k) => n.includes(k));
  return key ? `DIREÇÃO DO NICHO (possibilidades, não template): ${NICHE_STYLES[key]}.` : "";
}

/** Menu de linguagens para o system prompt do diretor de arte. */
export function languagesMenu(nicho: string): string {
  const key = Object.keys(NICHE_AFFINITY).find((k) =>
    nicho.toLowerCase().includes(k.split("_")[0]));
  const hint = key
    ? ` Para este nicho, considere especialmente: ${NICHE_AFFINITY[key].join(", ")}.`
    : "";
  return "LINGUAGENS VISUAIS disponíveis (combine, não copie): " +
    VISUAL_LANGUAGES.map((l) => l.nome).join(", ") + "." + hint;
}
