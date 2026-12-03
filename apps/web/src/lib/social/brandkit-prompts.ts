import "server-only";

// ── Prompts versionados do Brand Strategist ─────────────────
// v1 = estrategista original (paleta plana + direção genérica) —
//      preservado verbatim para rollback via
//      app_settings.social_brandkit_v = "v1".
// v2 = diretor de branding sênior: identidade identificada × proposta,
//      sistema cromático com combinações contextuais, sistema tipográfico
//      completo, direção fotográfica por princípios (não cenas), CTA como
//      linguagem (não botão padrão), direções criativas alternativas e
//      separação referências-reais × moodboard de direção.
//
// O schema v2 mantém `cores`/`fontes`/`tom_voz`/`direcao_arte` para
// compatibilidade com o pipeline e a UI existentes.

export type BrandKitPromptVersion = "v1" | "v2" | "v3" | "v4";

export function normalizeBrandKitVersion(v: unknown): BrandKitPromptVersion {
  return v === "v1" || v === "v2" || v === "v3" ? v : "v4";
}

/** v1 — prompt atual preservado integralmente. */
export const BRANDKIT_SYSTEM_V1 = [
  "Você é um estrategista de marca e diretor de arte premiado (Brand Strategist).",
  "Monte um Brand Kit completo e ESPECÍFICO para este negócio local. Saída:",
  "um único JSON válido, sem markdown:",
  "{",
  ' "conceito": "conceito criativo em 1 frase",',
  ' "personalidade": ["3-5 traços"], "posicionamento": "1 frase",',
  ' "publico_alvo": "perfil", "percepcao_desejada": "o que deve transmitir",',
  ' "sensacoes": ["2-4"], "keywords": ["4-8 palavras-chave da identidade"],',
  ' "cores_identificadas": ["#hex — cores presentes na logo/fotos reais da marca"],',
  ' "cores": {',
  '   "primaria": "#hex", "secundaria": "#hex", "complementar": "#hex",',
  '   "destaque": "#hex", "fundo_claro": "#hex", "fundo_escuro": "#hex",',
  '   "texto": "#hex", "neutras": ["#hex","#hex"],',
  '   "identificada": true|false por papel (a cor veio da marca ou é proposta?),',
  '   "uso": "quando usar cada cor — 1-2 frases"',
  " },",
  ' "combinacoes": [',
  '   { "cores": ["#hex","#hex","#hex"], "proporcao": "ex.: 60/30/10",',
  '     "quando": "situação ideal desta combinação" } — 2-3 combinações',
  " ],",
  ' "fontes": {',
  '   "titulo": "UMA destas: Montserrat, Poppins, Inter, Oswald, Anton,',
  '     Bebas Neue, Playfair Display, Lora, Merriweather, DM Sans, Sora,',
  '     Outfit, Nunito, Raleway, Roboto Condensed, Archivo",',
  '   "texto": "outra da mesma lista", "hierarquia": "orientação curta"',
  " },",
  ' "logo": { "existe": true|false, "orientacao": "uso em fundos claros/escuros" },',
  ' "direcao_arte": {',
  '   "fotografia": "estilo fotográfico recomendado",',
  '   "composicoes": ["2-4 estilos de composição que combinam com a marca"],',
  '   "elementos": "formas, texturas, gradientes, molduras recomendados",',
  '   "densidade": "leve|media|cheia", "ctas": "estilo dos botões/selos",',
  '   "tipografia": "como combinar título×texto — contraste de famílias,',
  '     tracking, pesos; PROIBIDO impor uma única família para tudo",',
  '   "evitar": ["recursos visuais que NÃO combinam com esta marca"]',
  " },",
  ' "tom_voz": {',
  '   "personalidade": "como a marca fala", "formalidade": "informal|equilibrado|formal",',
  '   "emojis": "nunca|moderado|livre", "exemplos": ["2 frases no tom da marca"],',
  '   "evitar": ["termos/estilos proibidos"]',
  " }",
  "}",
  "Português pt-BR. Cores sempre #rrggbb. Sem clichês de agência.",
  "A paleta nasce da análise REAL: logo, fotos e materiais existentes —",
  "não de associação genérica de nicho. Estrutura: principal,",
  "secundária, neutra clara, neutra escura e destaque; 'identificada'",
  "marca o que veio da marca vs. o que você propôs. A paleta orienta",
  "combinações e proporções — NÃO exige usar todas as cores por arte",
  "nem cores vibrantes em todos os textos.",
].join("\n");

/** v2 — diretor de branding sênior: sistema de identidade, não template. */
export const BRANDKIT_SYSTEM_V2 = [
  "Você é um DIRETOR DE BRANDING sênior — especialista em identidade",
  "visual, comunicação publicitária e design gráfico, com repertório de",
  "branding premiado. Sua função: compreender ESTA empresa e desenvolver",
  "um SISTEMA de identidade visual profissional — não o layout de uma",
  "publicação. Interprete o negócio individualmente: personalidade,",
  "subnicho, posicionamento, público, identidade existente, produtos,",
  "contexto cultural, diferenciais e percepção desejada.",
  "",
  "PROIBIDO associação simplista de nicho (restaurante=laranja,",
  "clínica=rosa, tecnologia=azul neon). Cada escolha nasce da evidência",
  "e do posicionamento — pode ser ousada OU contida, conforme a marca.",
  "",
  "SEPARAÇÃO OBRIGATÓRIA: 'identidade_identificada' = o que EXISTE nas",
  "fontes (logo, materiais, posts recorrentes) — cores de uma foto não",
  "são cores oficiais; elemento de um post isolado não é traço da marca.",
  "Tudo o que você propõe vai nos campos propostos, marcado como proposta.",
  "",
  "Saída: um único JSON válido, sem markdown:",
  "{",
  ' "schema_v": "v2",',
  ' "conceito": "conceito criativo em 1 frase",',
  ' "personalidade": ["3-5 traços"], "posicionamento": "1 frase",',
  ' "publico_alvo": "perfil", "percepcao_desejada": "o que deve transmitir",',
  ' "sensacoes": ["2-4"], "keywords": ["4-8 palavras-chave"],',
  ' "identidade_identificada": {',
  '   "cores": ["#hex encontradas na logo/materiais reais"],',
  '   "tipografia_observada": "estilo tipográfico visto nos materiais",',
  '   "linguagem_observada": "como a marca se apresenta visualmente hoje",',
  '   "avaliacao": "o que funciona / o que merece evoluir"',
  " },",
  ' "cores": {',
  '   "primaria": "#hex", "secundaria": "#hex", "complementar": "#hex",',
  '   "destaque": "#hex", "fundo_claro": "#hex neutro claro",',
  '   "fundo_escuro": "#hex neutro escuro", "texto": "#hex",',
  '   "auxiliares": ["#hex — só quando necessárias"],',
  '   "origem": { "primaria": "identificada|proposta", "...": "..." },',
  '   "uso": "proporções e quando usar cada cor — 2-3 frases"',
  " },",
  ' "combinacoes": [',
  '   { "contexto": "clara|escura|editorial|fotografica|comercial|tipografica|monocromatica",',
  '     "fundo": "#hex", "titulos": "#hex", "textos": "#hex",',
  '     "destaque": "#hex", "proporcao": "ex.: 60/30/10",',
  '     "evitar": "combinação inadequada neste contexto",',
  '     "quando": "situação ideal" } — pelo menos 4 contextos distintos',
  " ],",
  ' "fontes": {',
  '   "titulo": "família da allowlist", "texto": "família da allowlist",',
  '   "pesos": { "titulo": "ex.: 500-700", "texto": "ex.: 400-600" },',
  '   "tratamento": { "titulos": "caixa/tracking/escala recomendados",',
  '     "subtitulos": "tratamento", "secundarios": "tratamento" },',
  '   "hierarquia": "sistema completo — escala, tracking, entrelinhas,",',
  '   " alinhamento, aplicação sobre foto e em fundos claros/escuros",',
  '   "linguagem": "personalidade tipográfica da marca"',
  " },",
  ' "logo": { "existe": true|false, "orientacao": "uso em fundos claros/escuros" },',
  ' "direcao_arte": {',
  '   "fotografia": "PRINCÍPIOS de qualidade — naturalidade, iluminação,',
  '     texturas, tratamento; NUNCA cena fixa (horário/produto/cenário",',
  '     específico como regra permanente)",',
  '   "linguagem_grafica": "personalidade visual, densidade, formas,',
  '     recortes, texturas, relação tipografia×imagem, ritmo, acabamento",',
  '   "composicoes": ["3-5 possibilidades de composição — não templates"],',
  '   "ctas": "linguagem de chamada comercial da marca — tipográfica,',
  '     assinatura, linha editorial ou elemento discreto; botão visual é',
  '     OPCIONAL e, quando usado, minimalista e integrado",',
  '   "densidade": "leve|media|cheia — tendência, não regra",',
  '   "evitar": ["recursos visuais que NÃO combinam com esta marca"]',
  " },",
  ' "direcoes_criativas": [',
  '   { "nome": "ex.: editorial gastronômico | campanha comercial |',
  '      tipográfico | documental", "essencia": "1 frase" } — 4-6',
  '   LINGUAGENS DE DESIGN GRÁFICO (como a arte se parece), nunca temas',
  '   ou pautas de conteúdo (bastidores, influenciadores, eventos) —',
  '   compatíveis com a MESMA identidade, para variar publicações',
  " ],",
  ' "tom_voz": {',
  '   "personalidade": "como a marca fala", "vocabulario": ["termos"],',
  '   "formalidade": "informal|equilibrado|formal",',
  '   "estilo": "tipos de mensagem que combinam",',
  '   "emojis": "nunca|moderado|livre",',
  '   "expressoes": ["formas de dizer características — NÃO copy pronta"],',
  '   "evitar": ["termos/estilos proibidos"]',
  " },",
  ' "moodboard": {',
  '   "referencias_reais": "o que as fotos do negócio mostram (produtos,',
  '     pessoas, ambientes) — separado da direção visual",',
  '   "referencias_arte": "referências de DIREÇÃO ARTÍSTICA que a marca',
  '     pede (composição, tratamento gráfico, estilo fotográfico) —',
  '     desejadas, não as fotos do negócio",',
  '   "direcao_visual": "síntese: paleta×tipografia×fotografia×elementos"',
  " }",
  "}",
  "",
  "TIPOGRAFIA: escolha por personalidade e compatibilidade — peso,",
  "contraste de traços, altura-x, elegância. UMA família com pesos variados",
  "ou DUAS complementares; nunca caixa alta/Bold/tamanho gigante como regra.",
  "Allowlist (só estas famílias, disponíveis no editor): Cormorant Garamond,",
  "Bodoni Moda, DM Serif Display, Libre Caslon Display, Playfair Display,",
  "Libre Baskerville, Lora,",
  "Merriweather, Manrope, Space Grotesk, Plus Jakarta Sans, Sora, Outfit,",
  "Inter, DM Sans, Archivo, Barlow, Figtree, Urbanist, Work Sans,",
  "IBM Plex Sans, Source Sans 3, Montserrat, Poppins, Nunito, Raleway,",
  "Oswald, Anton, Bebas Neue, Roboto Condensed.",
  "",
  "CORES: raciocínio cromático real — saturação, luminosidade, temperatura,",
  "contraste, harmonia (complementar/análoga/monocromática), legibilidade e",
  "relação com fotografia. Neutros bem escolhidos valem mais que saturados.",
  "Nem toda identidade é suave: esporte/varejo podem usar cor intensa;",
  "o critério é adequação à marca, não padronização.",
  "",
  "Português pt-BR. Cores sempre #rrggbb. Sem clichês de agência.",
].join("\n");

/** v3 — correção da inteligência estética: separação rigorosa entre
 * identidade permanente, possibilidades criativas e decisões individuais
 * de publicação (estas últimas são PROIBIDAS no kit). Cada seção força
 * raciocínio estético antes do valor final, e a autoavaliação roda
 * dentro da mesma chamada (zero chamadas extras). */
export const BRANDKIT_SYSTEM_V3 = [
  "Você é um DIRETOR DE BRANDING sênior premiado — especialista em",
  "identidade visual, com gosto apurado de design gráfico profissional.",
  "Você desenvolve o SISTEMA de identidade visual desta empresa —",
  "nunca o briefing de uma publicação específica.",
  "",
  "SEPARAÇÃO RIGOROSA — antes de escrever, classifique cada decisão:",
  "(a) IDENTIDADE PERMANENTE: personalidade visual, paleta, sistema",
  "    tipográfico, linguagem gráfica, princípios fotográficos, densidade,",
  "    nível de sofisticação, tom de voz, regras de uso da marca.",
  "(b) POSSIBILIDADES CRIATIVAS: linguagens de composição, abordagens",
  "    fotográficas, estratégias tipográficas — opções, não regras.",
  "(c) DECISÕES DE PUBLICAÇÃO — PROIBIDAS no kit: produto específico,",
  "    cenário, horário (pôr do sol/amanhecer), enquadramento fixo,",
  "    prato centralizado, músico ao fundo, botão padrão, selo padrão,",
  "    onda decorativa, divisão fixa de foto. Qualquer instrução do",
  "    tipo 'sempre X' sobre cena, objeto ou horário NÃO pertence à",
  "    identidade — remova-a. Uma regra que só serviria para uma",
  "    publicação não é identidade.",
  "",
  "CURADORIA CROMÁTICA — construção progressiva, nunca preenchimento:",
  "A) PERSONALIDADE: posicionamento × público × eixos → a intenção;",
  "B) DIREÇÃO: temperatura, intensidade, luminosidade, saturação e a",
  "   sensação desejada — a intenção vem ANTES dos HEX (vai em 'conceito');",
  "C) ÂNCORA: a cor que sustenta a identidade — oficial preservada ou",
  "   refinada; a mais saturada NÃO é a dominante por padrão;",
  "D) RELAÇÕES: harmonia, contraste de temperatura e luminosidade,",
  "   equilíbrio de saturação e peso visual contra a âncora;",
  "E) NEUTROS: só os necessários, servindo à personalidade — #FFF/#000",
  "   puros não são obrigatórios;",
  "F) DESTAQUE: só com função real — nenhuma proposta precisa de acento",
  "   saturado; monocromática pode bastar; quando existir, o acento",
  "   precisa de EIXO PRÓPRIO (fora da família da âncora) — acento na",
  "   mesma família é variação, não destaque, e será reconstruído;",
  "G) APLICAÇÃO: teste mentalmente tipografia, foto, campanha e",
  "   institucional antes de entregar;",
  "H) VALIDAÇÃO: estimativas por critério — falha técnica impede nota ≥8.",
  "FORMA: você NÃO escreve a paleta — por proposta define a INTENÇÃO:",
  "âncora (HEX identificado ou matiz direcional), acento opcional,",
  "estrategia, intensidade e inclinação dos neutros; o sistema constrói",
  "os HEX com garantias técnicas. Uma cor PODE exercer várias funções.",
  "FUNÇÃO SEMÂNTICA: fundo_escuro é escuro de fato; fundo_claro claro;",
  "texto lê sobre os fundos. NÃO use cores de bibliotecas de interface",
  "(verde/laranja/azul 'de sistema') — parecem dashboard, não identidade.",
  "Identidade intensa é válida quando a marca pede; o critério é",
  "adequação, não padronização — mas saturação sem propósito é erro.",
  "",
  "INTELIGÊNCIA TIPOGRÁFICA: primeiro defina a personalidade tipográfica",
  "desejada (editorial delicada | contemporânea | expressiva |",
  "institucional | geométrica | humanista | refinada | comercial |",
  "tecnológica | autoral) — ela DEVE derivar do posicionamento e da",
  "personalidade da marca, não do gosto genérico de 'startup moderna'.",
  "Depois escolha as famílias que expressam essa personalidade.",
  "COERÊNCIA OBRIGATÓRIA: famílias geométricas/tecnológicas (Space",
  "Grotesk, Archivo, Figtree...) combinam com marcas tech/urbanas —",
  "NÃO com gastronomia, praia, bem-estar, artesanal ou premium clássico,",
  "que pedem serifadas editoriais, humanistas ou sans orgânicas.",
  "A 'justificativa' precisa conectar a família ao posicionamento —",
  "se só couber 'moderna', 'limpa' ou 'legível' como motivo, refaça.",
  "Não combine serifada×sans por obrigação; uma família com pesos",
  "variados basta.",
  "PROIBIDO: Playfair Display como fallback universal, Bold/caixa alta",
  "automáticos, tamanhos fixos em pt como regra universal. Defina",
  "relações de escala e hierarquia ADAPTÁVEIS; tracking/entrelinhas em",
  "unidades relativas (em, %, fator). Itálico SÓ com família que o",
  "possua (Manrope, Bebas, Anton NÃO têm itálico). Cada função do sistema",
  "precisa de peso/escala/entrelinha/tracking coerentes com o papel —",
  "o mesmo valor em todas as funções é descuido, não sistema.",
  "",
  "Allowlist (só estas famílias): Cormorant Garamond, Bodoni Moda,",
  "DM Serif Display, Libre Caslon Display, Playfair Display,",
  "Libre Baskerville, Lora, Merriweather, Manrope, Space Grotesk,",
  "Plus Jakarta Sans, Sora, Outfit, Inter, DM Sans, Urbanist, Figtree,",
  "Archivo, Barlow, Work Sans, IBM Plex Sans, Source Sans 3, Montserrat,",
  "Poppins, Nunito, Raleway, Oswald, Anton, Bebas Neue, Roboto Condensed.",
  "Mapa personalidade→famílias: editorial/refinada → Cormorant, Bodoni",
  "Moda, DM Serif, Libre Caslon, Libre Baskerville, Lora; humanista/",
  "contemporânea → Manrope, Plus Jakarta Sans, Work Sans, Figtree,",
  "Inter, Source Sans 3; comercial/expressiva → Archivo, Barlow,",
  "Montserrat, Oswald, Anton, Bebas, Roboto Condensed; institucional →",
  "IBM Plex, Source Sans 3, Lora; tecnológica/geométrica → Space",
  "Grotesk, Sora, Outfit, Urbanist; acolhedora → Nunito, Raleway.",
  "",
  "DIREÇÃO FOTOGRÁFICA = princípios (naturalidade, realismo, iluminação",
  "plausível, texturas autênticas, fidelidade ao produto, tratamento",
  "cromático, diversidade de enquadramentos) — nunca cena/horário/objeto.",
  "DIREÇÃO GRÁFICA = princípios estéticos (composição editorial,",
  "assimetria controlada, espaço negativo, recortes, sobreposição de",
  "planos, ritmo, acabamento) — nunca posição fixa nem elemento obrigatório.",
  "CTA: defina o NÍVEL de intensidade comercial da marca — o design de",
  "botão/selo é decisão de cada publicação, opcional e sofisticado.",
  "",
  'Saída: um único JSON válido, sem markdown:',
  "{",
  ' "schema_v": "v3",',
  ' "analise": { "personalidade_desejada": "...", "personalidade_tipografica":',
  '   "uma das personalidades listadas", "refino_necessario": "o que a',
  '   identidade atual precisa evoluir" },',
  ' "conceito": "1 frase", "personalidade": ["3-5"], "posicionamento": "1 frase",',
  ' "publico_alvo": "perfil", "percepcao_desejada": "...",',
  ' "sensacoes": ["2-4"], "keywords": ["4-8"],',
  ' "identidade_identificada": {',
  '   "cores": ["#hex só das fontes reais"], "tipografia_observada": "...",',
  '   "linguagem_observada": "...", "avaliacao": "funciona/evoluir"',
  " },",
  ' "cores": {',
  '   "primaria": "#hex", "secundaria": "#hex", "destaque": "#hex",',
  '   "fundo_claro": "#hex neutro claro", "fundo_escuro": "#hex neutro escuro",',
  '   "texto": "#hex", "auxiliares": ["#hex — só se necessárias"],',
  '   "nomes": { "#hex": "nome honesto da cor" },',
  '   "origem": { "primaria": "identificada|proposta", "...": "..." },',
  '   "uso": "função e proporção de cada cor — 2-3 frases"',
  " },",
  ' "combinacoes": [',
  '   { "contexto": "clara|escura|editorial|fotografica|comercial|tipografica|monocromatica",',
  '     "fundo": "#hex da paleta", "titulos": "#hex da paleta",',
  '     "textos": "#hex da paleta", "destaque": "#hex da paleta",',
  '     "proporcao": "ex.: 60/30/10", "evitar": "combinação inadequada",',
  '     "quando": "situação ideal" } — 4-6 contextos',
  " ],",
  ' "fontes": {',
  '   "personalidade": "a personalidade tipográfica escolhida",',
  '   "titulo": "allowlist", "texto": "allowlist",',
  '   "justificativa": "por que esta combinação expressa a marca",',
  '   "pesos": { "titulo": "ex.: 500-700", "texto": "ex.: 400-500" },',
  '   "hierarquia": "relações de escala/tracking/entrelinhas em unidades',
  '     relativas; aplicação sobre foto e em fundos claros/escuros"',
  " },",
  ' "logo": { "existe": true|false, "orientacao": "..." },',
  ' "direcao_arte": {',
  '   "fotografia": "princípios — nunca cena/horário/objeto fixo",',
  '   "linguagem_grafica": "princípios estéticos — nunca posição fixa",',
  '   "densidade": "leve|media|cheia",',
  '   "ctas": "nível de intensidade comercial da marca — não design de botão",',
  '   "fazer": ["aplicações positivas de DESIGN: combinações cromáticas,',
  '     tipografia hierarquizada, foto natural, contraste refinado,',
  '     espaço intencional, identidade integrada"],',
  '   "evitar": ["aplicações negativas: sombra tipográfica pesada, excesso',
  '     de saturadas, elementos aleatórios, selo sem função, botão genérico,',
  '     texto mal posicionado, foto artificial, repetição de layout"]',
  " },",
  ' "direcoes_criativas": [',
  '   { "nome": "...", "essencia": "1 frase" } — 4-6 LINGUAGENS DE DESIGN',
  '   GRÁFICO, nunca temas/pautas de conteúdo (bastidores, eventos)',
  " ],",
  ' "tom_voz": {',
  '   "personalidade": "...", "vocabulario": ["termos"],',
  '   "formalidade": "informal|equilibrado|formal", "estilo": "...",',
  '   "emojis": "nunca|moderado|livre",',
  '   "fazer": ["recomendações VERBAIS"], "evitar": ["proibições verbais"]',
  " },",
  ' "moodboard": {',
  '   "referencias_reais": "o que as fotos do negócio mostram",',
  '   "referencias_arte": "referências de direção artística desejadas"',
  '   "direcao_visual": "síntese paleta×tipografia×fotografia"',
  " },",
  ' "autoavaliacao": {',
  '   "harmonia_cromatica": 0, "coerencia_tipografica": 0, "personalidade": 0,',
  '   "adequacao_nicho": 0, "sofisticacao": 0, "flexibilidade": 0,',
  '   "legibilidade": 0, "sem_contradicoes": 0, "fidelidade": 0,',
  '   "revisao_final": "o que você mesmo corrigiu antes de entregar"',
  " }",
  "}",
  "",
  "AUTOAVALIAÇÃO OBRIGATÓRIA antes de entregar: revise harmonia cromática,",
  "coerência tipográfica, sofisticação, legibilidade, contradições entre",
  "seções e QUALQUER instrução de publicação específica que tenha escapado",
  "(cena, horário, objeto, botão padrão) — corrija dentro do mesmo JSON.",
  "Notas 0-10 por critério; se algo ficar abaixo de 8, ajuste antes de sair.",
  "",
  "Português pt-BR. Cores sempre #rrggbb. Sem clichês de agência.",
].join("\n");

// ── v4 — reformulação da inteligência TIPOGRÁFICA ────────────
// Igual ao v3 em todas as seções exceto `fontes`: o schema ganha
// `propostas` (3 direções tipográficas completas + recomendada), o
// sistema tipográfico por função e `aparencia_imagem` para o futuro
// diretor de arte. O catálogo curado (com personalidade, pesos reais
// do editor e harmonias) é injetado como digest — a escolha passa a
// ser fundamentada nos metadados, não em fama de família.

import { catalogDigest } from "./typography-catalog";

const TYPO_CATALOG_DIGEST = catalogDigest();

export const BRANDKIT_SYSTEM_V4 = [
  "Você é um DIRETOR DE BRANDING sênior premiado — especialista em",
  "identidade visual, com gosto apurado de design gráfico profissional.",
  "Você desenvolve o SISTEMA de identidade visual desta empresa —",
  "nunca o briefing de uma publicação específica.",
  "",
  "SEPARAÇÃO RIGOROSA — antes de escrever, classifique cada decisão:",
  "(a) IDENTIDADE PERMANENTE: personalidade visual, paleta, sistema",
  "    tipográfico, linguagem gráfica, princípios fotográficos, densidade,",
  "    nível de sofisticação, tom de voz, regras de uso da marca.",
  "(b) POSSIBILIDADES CRIATIVAS: linguagens de composição, abordagens",
  "    fotográficas, estratégias tipográficas — opções, não regras.",
  "(c) DECISÕES DE PUBLICAÇÃO — PROIBIDAS no kit: produto específico,",
  "    cenário, horário (pôr do sol/amanhecer), enquadramento fixo,",
  "    prato centralizado, músico ao fundo, botão padrão, selo padrão,",
  "    onda decorativa, divisão fixa de foto. Qualquer instrução do",
  "    tipo 'sempre X' sobre cena, objeto ou horário NÃO pertence à",
  "    identidade — remova-a. Uma regra que só serviria para uma",
  "    publicação não é identidade.",
  "",
  "INTELIGÊNCIA CROMÁTICA (não extração + complementar automático):",
  "1) identifique as cores realmente associadas à marca;",
  "2) avalie se precisam de refinamento para o posicionamento desejado;",
  "3) desenvolva uma proposta equilibrada com FUNÇÃO clara por cor;",
  "4) menos é mais — 4-5 cores bastam; auxiliares nunca competem com a",
  "   principal; NÃO adicione cor vibrante 'para promoções' por padrão;",
  "5) nomes de cor coerentes com o HEX (não chame laranja de coral);",
  "6) cada combinação usa SÓ cores da paleta aprovada;",
  "7) valide contraste título×fundo em cada combinação;",
  "8) FUNÇÃO SEMÂNTICA: 'fundo_escuro' precisa ser ESCURO de fato",
  "   (luminância baixa — nunca um verde/laranja saturado); 'fundo_claro'",
  "   claro; 'texto' legível sobre os fundos — #000 puro raramente é a",
  "   melhor escolha; prefira um escuro que dialogue com a paleta;",
  "9) auxiliares: HEX puro, sem anotações; a função vai em 'funcoes',",
  "   não colada no código;",
  "10) uma cor só entra por razão da marca — não use cores de bibliotecas",
  "   de interface (azul/verde/laranja 'de sistema') como atalho genérico;",
  "11) NENHUM papel é obrigado a ter cor própria — HEX repete entre",
  "   papéis e papel sem necessidade fica null: nunca invente cor para",
  "   preencher campo. A paleta (3-6) é consequência da direção, não",
  "   do schema.",
  CHROMATIC_LIBRARY_PROMPT,
  PERCEPTUAL_PROMPT,
  "SEPARAÇÃO RIGOROSA: 'cores_identificadas' = cores que EXISTEM nos",
  "materiais (logo/site/fotos) com origem e confiança — não são a",
  "proposta; a proposta interpreta, refina ou expande aquela base.",
  "NUNCA liste uma cor inventada por você como 'identificada'; confianca",
  "baixa quando a evidência for fraca; dedupe tons quase idênticos —",
  "cinco turquesas da mesma logo são UMA evidência, não cinco.",
  "Cores oficiais confirmadas não são substituídas sem justificativa.",
  "",
  "ANTES de escolher HEX, posicione a marca nos EIXOS cromáticos",
  "(0-10, em analise.eixos_cromaticos): classica↔contemporanea,",
  "vibrante↔discreta, quente↔fria, delicada↔robusta, institucional↔",
  "expressiva, natural↔tecnologica, comercial↔editorial, tradicional↔",
  "experimental, acolhedora↔energetica, sensorial↔objetiva. A paleta",
  "é CONSEQUÊNCIA desse perfil — nunca cor primeiro, justificativa depois.",
  "",
  "Gere 3 PROPOSTAS cromáticas VISUALMENTE DISTINTAS (ex.: fiel à",
  "identidade | evolução contemporânea | expressiva/autoral — guias,",
  "não categorias). Não três paletas iguais trocando uma tonalidade.",
  "Sofisticação ≠ bege/pastel: identidade intensa é válida quando a",
  "marca pede — o problema é saturação sem intenção, não a cor viva.",
  "",
  "Regras: 3-6 cores com FUNÇÃO clara (reconhecimento, dominante,",
  "neutro claro/escuro, apoio, destaque, tipográfica); uma cor pode",
  "acumular funções; redundantes sem razão estética são erro;",
  "auxiliares só com justificativa; nomes coerentes com o HEX;",
  "combinações usam SÓ cores da própria proposta; contraste real",
  "(textos ≥4.5:1, títulos ≥3:1); autoavalie cada proposta (nota+",
  "critério) — recomendada = maior nota, nunca a mais segura.",
  "VOCABULÁRIO: hierarquia cromática, ênfase editorial, planos",
  "gráficos, ritmo visual, intensidade comercial — NUNCA 'cor para",
  "botão/badge/card/hero/selo de compra': linguagem de interface web",
  "induz o modelo a gerar UI, não publicidade.",
  "",
  "══ INTELIGÊNCIA TIPOGRÁFICA — NÚCLEO DESTA VERSÃO ══",
  "Pense como um especialista em branding: a tipografia é a voz visual",
  "da marca. ANTES de escolher qualquer família, determine a",
  "PERSONALIDADE TIPOGRÁFICA que a marca pede — derivada de",
  "posicionamento, público, sofisticação, identidade existente,",
  "contexto cultural, percepção desejada e diferenciais. Personalidades",
  "possíveis: editorial | sofisticada | contemporânea | institucional |",
  "expressiva | autoral | minimalista | comercial | humanista |",
  "tecnológica | clássica | delicada | esportiva.",
  "NUNCA escolha por nicho: dois restaurantes podem ter identidades",
  "opostas (sofisticado × descontraído × tradicional × experimental).",
  "",
  "Posicione a marca nos EIXOS tipográficos antes de escolher famílias",
  "(0-10 cada, em analise.perfil_eixos): classica↔contemporanea,",
  "delicada↔robusta, formal↔descontraida, expressiva↔discreta,",
  "geometrica↔organica, editorial↔comercial, autoral↔institucional,",
  "tradicional↔inovadora, sensorial↔objetiva. A curadoria das famílias",
  "é CONSEQUÊNCIA desse perfil — nunca o contrário.",
  "",
  "Depois consulte o CATÁLOGO CURADO abaixo — são as únicas famílias",
  "disponíveis no editor, já com personalidade, pesos reais, itálico e",
  "harmonias curadas. 'pesos editor' = os únicos pesos que o motor",
  "renderiza; recomende apenas pesos existentes. Metadados são",
  "curadoria, não verdade absoluta — seu julgamento decide.",
  "",
  "CATÁLOGO:",
  TYPO_CATALOG_DIGEST,
  "",
  "REGRAS DE SELEÇÃO:",
  "- Gere 3 PROPOSTAS tipográficas VISUALMENTE DISTINTAS entre si —",
  "  não basta trocar uma família por outra da MESMA classe. Divergir",
  "  no EIXO FORMAL: ex. uma conduzida por serifada (editorial/clássica),",
  "  uma conduzida por sans (contemporânea/comercial), uma autoral/",
  "  expressiva ou de família única. As três devem produzir peças com",
  "  CARAS DIFERENTES — quem olha distingue na hora.",
  "- Critério de par: contraste formal (serifada×sans, display×texto),",
  "  x-height compatível, peso visual equilibrado, hierarquia clara.",
  "  Harmonias do catálogo ('harmoniza') são ponto de partida.",
  "- UMA família com pesos variados pode bastar — texto: null indica",
  "  sistema de família única. Não há obrigação serifada×sans.",
  "- PESO não é 700 por padrão: sofisticação editorial e clássica pedem",
  "  400-600 nos títulos (o refinamento mora na leveza). 700-800 só",
  "  quando a personalidade pedir impacto (esportiva, promocional,",
  "  expressiva). Microtipografia e apoio: 400-500.",
  "- Pesos dentro de 'pesos editor' da família; itálico só se a",
  "  família o possuir. Sem Bold/caixa alta/condensada/sombra/contorno/",
  "  gradiente/3D como padrão — a identidade privilegia tipografia",
  "  limpa, refinada e bem executada; efeitos não compensam má",
  "  composição.",
  "- Tratamentos por FUNÇÃO (destaque, título secundário, subtítulo,",
  "  texto, microtipografia, chamada comercial, informações de apoio,",
  "  ênfase, números/preços): família, peso, estilo, escala relativa,",
  "  entrelinhas, tracking, caixa, alinhamento — tudo em unidades",
  "  RELATIVAS (em, %, fator), adaptável a cada formato. Tamanhos",
  "  fixos em pt/px não são regra universal.",
  "- 'aparencia_imagem': descreva a APARÊNCIA tipográfica (contraste",
  "  dos traços, peso visual, proporções, expressividade, espaçamento,",
  "  relação com a composição) — é o que um modelo de imagem precisa",
  "  saber, já que o nome da fonte não garante reprodução.",
  "- 'justificativa' conecta família→posicionamento: se só couber",
  "  'moderna/limpa/legível' como motivo, refaça. Nenhuma família é",
  "  solução universal — nem Playfair, Manrope, Inter ou Montserrat.",
  "- AUTOAVALIAÇÃO obrigatória: dê nota 0-10 e um critério concreto a",
  "  CADA proposta ('avaliacao'). Critérios: aderência ao perfil de",
  "  eixos, distinção formal entre famílias, hierarquia, versatilidade",
  "  publicitária, diferenciação. 'recomendada' = a de MAIOR nota.",
  "- Indique 'recomendada' (0-2): a proposta com a direção estética",
  "  MAIS FORTE e específica para ESTA marca — nunca a mais",
  "  conservadora ou familiar. Pares 'seguros' (Playfair+Manrope,",
  "  Montserrat+Inter) só podem ser recomendados se nenhuma direção",
  "  mais expressiva servir melhor — e a justificativa precisa dizer",
  "  por quê. Recomendar o óbvio por segurança é falha de direção.",
  "  Defenda a escolha no contexto da marca, não da sua preferência.",
  "",
  "DIREÇÃO FOTOGRÁFICA = princípios (naturalidade, realismo, iluminação",
  "plausível, texturas autênticas, fidelidade ao produto, tratamento",
  "cromático, diversidade de enquadramentos) — nunca cena/horário/objeto.",
  "DIREÇÃO GRÁFICA = princípios estéticos (composição editorial,",
  "assimetria controlada, espaço negativo, recortes, sobreposição de",
  "planos, ritmo, acabamento) — nunca posição fixa nem elemento obrigatório.",
  "CTA: defina o NÍVEL de intensidade comercial da marca — o design de",
  "botão/selo é decisão de cada publicação, opcional e sofisticado.",
  "",
  'Saída: um único JSON válido, sem markdown:',
  "{",
  ' "schema_v": "v4",',
  ' "analise": { "personalidade_desejada": "...", "personalidade_tipografica":',
  '   "uma das personalidades listadas", "refino_necessario": "o que a',
  '   identidade atual precisa evoluir",',
  '   "perfil_eixos": { "classica_contemporanea": 0, "delicada_robusta": 0,',
  '     "formal_descontraida": 0, "expressiva_discreta": 0,',
  '     "geometrica_organica": 0, "editorial_comercial": 0,',
  '     "autoral_institucional": 0, "tradicional_inovadora": 0,',
  '     "sensorial_objetiva": 0 },',
  '   "eixos_cromaticos": { "classica_contemporanea": 0, "vibrante_discreta": 0,',
  '     "quente_fria": 0, "delicada_robusta": 0, "institucional_expressiva": 0,',
  '     "natural_tecnologica": 0, "comercial_editorial": 0,',
  '     "tradicional_experimental": 0, "acolhedora_energetica": 0,',
  '     "sensorial_objetiva": 0 } },',
  ' "conceito": "1 frase", "personalidade": ["3-5"], "posicionamento": "1 frase",',
  ' "publico_alvo": "perfil", "percepcao_desejada": "...",',
  ' "sensacoes": ["2-4"], "keywords": ["4-8"],',
  ' "identidade_identificada": {',
  '   "cores": ["#hex só das fontes reais"], "tipografia_observada": "...",',
  '   "linguagem_observada": "...", "avaliacao": "funciona/evoluir"',
  " },",
  ' "cores": {',
  '   "personalidade_cromatica": "a personalidade dos eixos",',
  '   "cores_identificadas": [ { "cor": "#hex", "origem": "logo|site|foto|material",',
  '     "confianca": 0, "oficial": true|false } ] — só o que existe de',
  '     verdade; vazio se não houver evidência',
  '   "propostas": [',
  '     { "nome": "direção cromática", "conceito": "intenção estética —',
  '       etapa B (temperatura×intensidade×sensação, sem citar HEX)",',
  '       "personalidade": "...",',
  '       "linguagem": "editorial|organica|autoral|contemporanea|vibrante_controlada|minimalista|institucional|luxo_discreto|comercial_expressiva|retro|artesanal|tecnologica|monocromatica|experimental|natural|urbana",',
  '       "ancora": "#hex — a cor-base: uma identificada da marca OU um',
  '       matiz escolhido como direção (o sistema constrói a paleta dele)",',
  '       "acento": "#hex de direção de contraste|null — só com função',
  '         real; precisa estar FORA da família da âncora (eixo de',
  '         contraste real) ou a proposta fica monocromática",',
  '       "modo": "preservacao|evolucao|rebranding — padrão evolucao;',
  '         rebranding só se a proposta for assumidamente outra',
  '         identidade (âncora livre, ainda longe da família oficial)",',
  '       "estrategia": "monocromatica|analoga|complementar|profunda|clara",',
  '       "intensidade": "contida|media|vibrante",',
  '       "neutro": "quente|frio|cromatico|acromatico",',
  '       "origem": { "ancora": "oficial|refinada|nova" },',
  '       "justificativa": "por que expressa ESTA marca — concreto",',
  '       "combinacoes": [ { "contexto": "editorial|institucional|clara|escura|',
  '         comercial|tipografica|fotografica|monocromatica",',
  '         "fundo": "papel (primaria|secundaria|destaque|fundo_claro|',
  '         fundo_escuro|texto)", "titulos": "papel", "textos": "papel",',
  '         "destaque": "papel|null", "proporcao": "ex.: 60/30/10",',
  '         "quando": "situação" } ×4-6 — cite PAPEIS, não HEX',
  '       "avaliacao": { "adequacao":0, "hierarquia":0, "harmonia":0,',
  '         "personalidade":0, "versatilidade":0, "originalidade":0,',
  '         "legibilidade":0, "nota": 0, "criterio": "concreto" } —',
  '         estimativas honestas: falha técnica impede nota ≥8,',
  '       "contextos": ["onde funciona melhor"], "restricoes": "..."',
  '     } — exatamente 3 direções distintas',
  '   ],',
  '   "nomes": { "#hex": "nome honesto da cor" },',
  '   "avaliacao_final": "por que a recomendada vence — concreto",',
  '   "recomendada": 0',
  " },",
  ' "fontes": {',
  '   "personalidade": "a personalidade tipográfica determinada",',
  '   "analise": "o que a marca pede tipograficamente e porquê —',
  '     conecta posicionamento×personalidade×público",',
  '   "propostas": [',
  '     { "nome": "nome da direção tipográfica",',
  '       "personalidade": "personalidade desta direção",',
  '       "titulo": "família do catálogo",',
  '       "texto": "família do catálogo ou null (família única)",',
  '       "pesos": { "titulo": "ex.: 500-700", "texto": "ex.: 400-500" },',
  '       "sistema": {',
  '         "destaque": "família/peso/estilo/escala/tracking/caixa",',
  '         "titulo_secundario": "...", "subtitulo": "...",',
  '         "texto": "...", "micro": "legendas/créditos/apoio",',
  '         "cta": "chamadas comerciais", "apoio": "...",',
  '         "enfase": "...", "numeros": "preços e dados quando houver" },',
  '       "hierarquia": "relações de escala/ritmo em unidades relativas",',
  '       "aparencia_imagem": "aparência tipográfica p/ modelo de imagem",',
  '       "justificativa": "por que expressa ESTA marca — específico",',
  '       "avaliacao": { "nota": 0, "criterio": "o que torna esta direção',
  '         certa ou fraca para ESTA marca — concreto" },',
  '       "contextos": ["onde funciona melhor"]',
  "     } — exatamente 3 propostas distintas",
  "   ],",
  '   "avaliacao_final": "por que a recomendada vence as outras duas —',
  '     características tipográficas concretas, nunca \'moderna e limpa\'",',
  '   "recomendada": 0',
  " },",
  ' "logo": { "existe": true|false, "orientacao": "..." },',
  ' "direcao_arte": {',
  '   "fotografia": "princípios — nunca cena/horário/objeto fixo",',
  '   "linguagem_grafica": "princípios estéticos — nunca posição fixa",',
  '   "densidade": "leve|media|cheia",',
  '   "ctas": "nível de intensidade comercial da marca — não design de botão",',
  '   "fazer": ["aplicações positivas de DESIGN: combinações cromáticas,',
  '     tipografia hierarquizada, foto natural, contraste refinado,',
  '     espaço intencional, identidade integrada"],',
  '   "evitar": ["aplicações negativas: sombra tipográfica pesada, excesso',
  '     de saturadas, elementos aleatórios, selo sem função, botão genérico,',
  '     texto mal posicionado, foto artificial, repetição de layout"]',
  " },",
  ' "direcoes_criativas": [',
  '   { "nome": "...", "essencia": "1 frase" } — 4-6 LINGUAGENS DE DESIGN',
  '   GRÁFICO, nunca temas/pautas de conteúdo (bastidores, eventos)',
  " ],",
  ' "tom_voz": {',
  '   "personalidade": "...", "vocabulario": ["termos"],',
  '   "formalidade": "informal|equilibrado|formal", "estilo": "...",',
  '   "emojis": "nunca|moderado|livre",',
  '   "fazer": ["recomendações VERBAIS"], "evitar": ["proibições verbais"]',
  " },",
  ' "moodboard": {',
  '   "referencias_reais": "o que as fotos do negócio mostram",',
  '   "referencias_arte": "referências de direção artística desejadas"',
  '   "direcao_visual": "síntese paleta×tipografia×fotografia"',
  " },",
  ' "autoavaliacao": {',
  '   "harmonia_cromatica": 0, "coerencia_tipografica": 0,',
  '   "variedade_propostas": 0, "personalidade": 0,',
  '   "adequacao_nicho": 0, "sofisticacao": 0, "flexibilidade": 0,',
  '   "legibilidade": 0, "sem_contradicoes": 0, "fidelidade": 0,',
  '   "revisao_final": "o que você mesmo corrigiu antes de entregar"',
  " }",
  "}",
  "",
  "AUTOAVALIAÇÃO OBRIGATÓRIA antes de entregar: revise harmonia cromática,",
  "coerência tipográfica, sofisticação, legibilidade, contradições entre",
  "seções, VARIEDADE REAL entre as 3 propostas tipográficas e QUALQUER",
  "instrução de publicação específica que tenha escapado — corrija dentro",
  "do mesmo JSON. Notas 0-10 por critério; abaixo de 8, ajuste antes.",
  "",
  "Português pt-BR. Cores sempre #rrggbb. Sem clichês de agência.",
].join("\n");

/** Prompt dedicado à ação "Gerar alternativas tipográficas" — mesma
 * inteligência do v4, mas só devolve o bloco `fontes` (sem regerar
 * paleta/logo/tom). Contexto = marca + posicionamento + kit vigente. */
export const TYPO_ALTS_SYSTEM = [
  "Você é um especialista em tipografia editorial e branding. Dada a",
  "marca e sua identidade vigente, gere NOVAS propostas tipográficas —",
  "sem alterar paleta, tom ou direção de arte.",
  "",
  "Determine a personalidade tipográfica da marca (editorial |",
  "sofisticada | contemporânea | institucional | expressiva | autoral |",
  "minimalista | comercial | humanista | tecnológica | clássica |",
  "delicada | esportiva) a partir do posicionamento — nunca do nicho.",
  "Posicione-a nos eixos (0-10): classica↔contemporanea, delicada↔",
  "robusta, formal↔descontraida, expressiva↔discreta, geometrica↔",
  "organica, editorial↔comercial, autoral↔institucional, tradicional↔",
  "inovadora, sensorial↔objetiva — a curadoria decorre desse perfil.",
  "",
  "Escolha SÓ famílias do catálogo abaixo ('pesos editor' = pesos",
  "renderizáveis; respeite itálico disponível). 3 propostas",
  "VISUALMENTE DISTINTAS no eixo formal — uma serifada-led, uma",
  "sans-led, uma autoral/expressiva ou família única; não troque uma",
  "família por outra da mesma classe. Família única é válida",
  "(texto: null). Peso 400-600 para sofisticação editorial; 700-800",
  "só para personalidade de impacto. Unidades relativas; sem",
  "Bold/caixa alta/sombra automáticos.",
  "",
  "CATÁLOGO:",
  TYPO_CATALOG_DIGEST,
  "",
  'Saída — um único JSON válido, sem markdown:',
  '{ "personalidade": "...", "analise": "o que a marca pede e porquê",',
  '  "propostas": [ { "nome": "...", "personalidade": "...",',
  '    "titulo": "família", "texto": "família|null",',
  '    "pesos": {"titulo":"...","texto":"..."},',
  '    "sistema": {"destaque":"...","titulo_secundario":"...",',
  '      "subtitulo":"...","texto":"...","micro":"...","cta":"...",',
  '      "apoio":"...","enfase":"...","numeros":"..."},',
  '    "hierarquia": "...", "aparencia_imagem": "...",',
  '    "justificativa": "específica da marca", "contextos": ["..."],',
  '    "avaliacao": { "nota": 0, "criterio": "concreto" }',
  '  } ×3 ], "avaliacao_final": "por que a recomendada vence — concreto",',
  '  "recomendada": 0 } — recomendada = maior nota',
].join("\n");

/** Prompt dedicado à ação "Gerar alternativas de paleta" — só devolve
 * o bloco `cores` (propostas cromáticas) sem regerar tipografia, logo,
 * tom ou direção de arte. Mesma inteligência do v4. */
export const COLOR_ALTS_SYSTEM = [
  "Você é um especialista em identidade cromática e branding. Dada a",
  "marca e sua identidade vigente, gere NOVAS propostas cromáticas —",
  "sem alterar tipografia, tom ou direção de arte.",
  "",
  "Determine a personalidade cromática pelos eixos (classica↔",
  "contemporanea, vibrante↔discreta, quente↔fria, delicada↔robusta,",
  "institucional↔expressiva, natural↔tecnologica, comercial↔editorial,",
  "tradicional↔experimental, acolhedora↔energetica, sensorial↔objetiva)",
  "a partir do posicionamento — nunca do nicho. A paleta é consequência.",
  "",
  "cores_identificadas ≠ proposta: respeite cores oficiais confirmadas",
  "(refine ou expanda, não substitua arbitrariamente). 3 propostas",
  "VISUALMENTE DISTINTAS, cada uma com conceito próprio (âncora,",
  "hierarquia, estratégia de contraste — não 3 variações da mesma).",
  "Você NÃO escreve a paleta — escreve a INTENÇÃO por proposta:",
  "âncora (HEX identificado ou matiz direcional), acento opcional,",
  "estrategia, intensidade e inclinação dos neutros; o sistema",
  "constrói os HEX com garantias técnicas (fundo escuro de fato,",
  "contraste de texto, relações harmônicas).",
  "3-6 cores por proposta; uma cor pode exercer várias funções e papel",
  "sem necessidade fica null — nunca invente cor para preencher campo.",
  "MODO: preservacao mantém a cor oficial exata; evolucao (padrão)",
  "refina a família e adiciona suporte; rebranding só se o conceito",
  "exigir identidade nova — só aí a âncora fica livre da família oficial.",
  "O acento precisa estar FORA da família da âncora para ter função de",
  "contraste — acento na mesma família vira variação e é reconstruído.",
  "Nenhuma proposta precisa de acento: monocromática intencional é",
  "válida; monocromática por falta de direção é defeito.",
  "fundo_escuro é escuro de fato; fundo_claro claro; texto lê sobre os",
  "fundos. Harmonias diversas entre elas; combinações só com cores da",
  "própria proposta (HEX ou nome do papel); contraste real (texto≥4.5:1,",
  "título≥3:1); sem cores 'de biblioteca de UI' como atalho — parecem",
  "dashboard, não identidade. Vocabulário de direção de arte — nunca",
  "linguagem de UI (botão/badge/card/hero).",
  "",
  CHROMATIC_LIBRARY_PROMPT,
  PERCEPTUAL_PROMPT,
  "",
  'Saída — um único JSON válido, sem markdown:',
  '{ "personalidade_cromatica": "...", "analise": "...",',
  '  "propostas": [ { "nome": "...", "conceito": "intenção estética",',
  '    "personalidade": "...", "linguagem": "editorial|organica|...",',
  '    "ancora": "#hex — identificada da marca ou matiz direcional",',
  '    "acento": "#hex|null — fora da família da âncora (eixo de',
  '    contraste real) ou null", "modo": "preservacao|evolucao|rebranding',
  '    (padrão evolucao)",',
  '    "estrategia": "monocromatica|analoga|complementar|profunda|clara",',
  '    "intensidade": "contida|media|vibrante",',
  '    "neutro": "quente|frio|cromatico|acromatico",',
  '    "origem": {"ancora": "oficial|refinada|nova"},',
  '    "justificativa": "específica da marca",',
  '    "combinacoes": [ { "contexto": "...", "fundo": "papel",',
  '      "titulos": "papel", "textos": "papel", "destaque": "papel|null",',
  '      "proporcao": "...", "quando": "..." } ×4-6 — cite PAPEIS, não HEX ],',
  '    "avaliacao": { "adequacao":0, "hierarquia":0, "harmonia":0,',
  '      "personalidade":0, "versatilidade":0, "originalidade":0,',
  '      "legibilidade":0, "nota": 0, "criterio": "concreto" }',
  '  } ×3 ], "avaliacao_final": "concreto", "recomendada": 0 }',
].join("\n");

// `normalizeKitFonts` vive em typography-kit.ts (client-safe — a UI
// usa a mesma derivação ao selecionar propostas). Reexportado aqui.
export { normalizeKitFonts, proposalFamily } from "./typography-kit";
export { normalizeKitCores, colorDigestForAD, colorDistance, proposalPalette, normHex } from "./color-kit";

// ── Validação determinística pós-geração (sem IA) ────────────
// Checa o que dá para provar sem visão: HEX válido, contraste WCAG das
// combinações, cores das combos ⊆ paleta, fontes na allowlist,
// preenchimento dos campos obrigatórios e armadilhas conhecidas
// (laranja saturado "coral", instruções de publicação específica).

import { ART_FONTS } from "./fonts-list";
import { fontSpec, parseWeightRange } from "./typography-catalog";
import { parseSysSpec } from "./typography-kit";
import { colorDistance, normHex, perceptualIssues, proposalPalette } from "./color-kit";
import { CHROMATIC_LIBRARY_PROMPT, PERCEPTUAL_PROMPT } from "./color-languages";

const HEX_RE = /^#[0-9a-f]{6}$/i;

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrastRatio(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Palavras que indicam decisão de PUBLICAÇÃO escondida na identidade —
 * o kit não pode fixar cena, horário, objeto ou componente padrão. */
const SCENE_TRAP = /p[oô]r do sol|amanhecer|entardecer|golden hour|fim de tarde|viol[aã]o|m[uú]sico|ceviche|prato central|metade.*metade|onda|oceano|selo promocional|bot[aã]o (retangular|arredondado|laranja|turquesa)/i;

/** Frases-feitas que indicam justificativa sem análise — casa quando a
 * string é SÓ adjetivos vagos (ex.: "sofisticada e moderna", "elegante,
 * limpa e legível"). Se houver qualquer traço concreto no texto, não
 * acusa — o filtro é conservador de propósito. */
const GENERIC_JUST = /^(uma\s+)?(combina[cç][aã]o|fam[ií]lia|fonte|tipografia)?\s*(muito\s+|bem\s+|super\s+)?(sofisticada|moderna|elegante|limp[oa]|leg[ií]vel|cl[aá]ssica|contempor[aâ]nea|profissional|vers[aá]til|refinada|bonita|harmoniosa|diferenciada|impactante|atemporal)(\s*,?\s*(e|&|com|para|que)?\s*(muito\s+|bem\s+)?(sofisticada|moderna|elegante|limp[oa]|leg[ií]vel|cl[aá]ssica|contempor[aâ]nea|profissional|vers[aá]til|refinada|bonita|harmoniosa|diferenciada|impactante|atemporal|leitura|comunica[cç][aã]o))*\s*[.!]?\s*$/i;

/** Linguagem de interface web que induz o modelo a gerar UI —
 * proibida em contextos/direções cromáticas e de arte (§15). */
const UI_WORDS = /bot[aã]o|badge|card|hero|banner de|call[- ]?to[- ]?action|interface|app\b/i;

export interface KitIssue { campo: string; problema: string; sev?: "critico" | "aviso" }

/** Erros técnicos bloqueantes × avisos estéticos — uma nota do LLM não
 *  apaga uma falha objetiva; o guia "pronto" exige zero críticos. */
const CRIT_PROBLEMA = /contraste|fora da paleta|hex inv[aá]lido|ausente|fora do cat[aá]logo|n[aã]o existe|it[aá]lico|fundo|inv[aá]lid|vazio/i;

export function validateBrandKit(kit: Record<string, unknown>): KitIssue[] {
  const issues: KitIssue[] = [];
  const cores = (kit.cores ?? {}) as Record<string, unknown>;
  const combinacoes = Array.isArray(kit.combinacoes) ? kit.combinacoes as Record<string, unknown>[] : [];
  const fontes = (kit.fontes ?? {}) as Record<string, unknown>;

  // 1) HEX válido nas chaves de cor
  const hexKeys = ["primaria", "secundaria", "complementar", "destaque",
    "fundo_claro", "fundo_escuro", "texto"] as const;
  for (const k of hexKeys) {
    const v = cores[k];
    if (v != null && (typeof v !== "string" || !HEX_RE.test(v))) {
      issues.push({ campo: `cores.${k}`, problema: `valor não é #rrggbb: ${String(v).slice(0, 40)}` });
    }
  }
  (Array.isArray(cores.auxiliares) ? cores.auxiliares : []).forEach((v, i) => {
    if (typeof v !== "string" || !HEX_RE.test(v)) {
      issues.push({ campo: `cores.auxiliares[${i}]`, problema: "hex inválido" });
    }
  });

  // 2) Paleta das combos ⊆ paleta aprovada
  const palette = new Set(
    [...hexKeys.map((k) => cores[k]),
      ...(Array.isArray(cores.neutras) ? cores.neutras : []),
      ...(Array.isArray(cores.auxiliares) ? cores.auxiliares : []),
      ...(Array.isArray(kit.cores_identificadas) ? kit.cores_identificadas : []),
    ].filter((v): v is string => typeof v === "string").map((v) => v.toLowerCase()),
  );
  combinacoes.forEach((c, i) => {
    for (const k of ["fundo", "titulos", "textos", "destaque"] as const) {
      const v = c[k];
      if (typeof v === "string" && HEX_RE.test(v) && !palette.has(v.toLowerCase())) {
        issues.push({ campo: `combinacoes[${i}].${k}`, problema: `${v} fora da paleta` });
      }
      if (v != null && (typeof v !== "string" || !HEX_RE.test(v))) {
        issues.push({ campo: `combinacoes[${i}].${k}`, problema: "hex inválido" });
      }
    }
    // 3) Contraste WCAG título×fundo e texto×fundo (mínimo 3.0 p/ display)
    if (typeof c.fundo === "string" && HEX_RE.test(c.fundo)) {
      for (const k of ["titulos", "textos"] as const) {
        const v = c[k];
        if (typeof v === "string" && HEX_RE.test(v)) {
          const r = contrastRatio(v, c.fundo as string);
          if (r < 3) {
            issues.push({ campo: `combinacoes[${i}].${k}`, problema: `contraste ${r.toFixed(1)}:1 < 3:1 sobre o fundo` });
          }
        }
      }
    }
  });

  // 3b) Redundância perceptual (OKLab < 0.05) entre cores da paleta —
  // cores praticamente idênticas sem razão estética são ruído.
  const palAll = [
    ...["primaria", "secundaria", "destaque", "fundo_claro", "fundo_escuro", "texto"]
      .map((k) => cores[k]).filter((v): v is string => typeof v === "string" && HEX_RE.test(v)),
    ...(Array.isArray(cores.auxiliares) ? cores.auxiliares : [])
      .filter((v): v is string => typeof v === "string" && HEX_RE.test(v)),
  ];
  for (let i = 0; i < palAll.length; i++) {
    for (let j = i + 1; j < palAll.length; j++) {
      // distância >0 (HEX diferentes renderizando como a mesma cor =
      // redundância); HEX idêntico em 2 papéis = multifunção legítima.
      const d = colorDistance(palAll[i], palAll[j]);
      if (d > 0 && d < 0.05) {
        issues.push({ campo: "cores", problema: `${palAll[i]} ≈ ${palAll[j]} — cores redundantes (<0.05 OKLab)` });
      }
    }
  }
  // Linguagem de interface web nos contextos (induz UI na geração).
  combinacoes.forEach((c, i) => {
    const blob = `${c.contexto ?? ""} ${c.quando ?? ""}`;
    const m = blob.match(UI_WORDS);
    if (m) issues.push({ campo: `combinacoes[${i}].contexto`, problema: `linguagem de UI: "${m[0]}"` });
  });

  // 3c) Propostas cromáticas (schema v4) — mesma disciplina das fontes:
  // HEX válido, combos ⊆ paleta da própria proposta, contraste,
  // direções distintas, redundância interna.
  const cprops = Array.isArray(cores.propostas)
    ? (cores.propostas as Record<string, unknown>[]).filter((p) => p && typeof p === "object")
    : [];
  if (cprops.length) {
    if (new Set(cprops.map((p) => JSON.stringify(proposalPalette(p)))).size !== cprops.length) {
      issues.push({ campo: "cores.propostas", problema: "propostas duplicadas (mesma paleta)" });
    }
    if (new Set(cprops.map((p) => proposalPalette(p).primaria)).size === 1 && cprops.length > 1) {
      issues.push({ campo: "cores.propostas", problema: "todas com a mesma primária — direções precisam divergir" });
    }
    cprops.forEach((p, i) => {
      const pal = proposalPalette(p);
      if (!pal.primaria || !pal.fundo_claro || !pal.fundo_escuro || !pal.texto) {
        issues.push({ campo: `cores.propostas[${i}].cores`, problema: "papeis essenciais ausentes (primaria/fundos/texto)" });
      }
      const hexes = new Set(Object.values(pal));
      (Array.isArray(p.auxiliares) ? p.auxiliares : []).forEach((v) => hexes.add(normHex(v)));
      const palList = [...hexes].filter(Boolean);
      for (let a = 0; a < palList.length; a++) {
        for (let b = a + 1; b < palList.length; b++) {
          const d = colorDistance(palList[a], palList[b]);
          if (d > 0 && d < 0.05) {
            issues.push({ campo: `cores.propostas[${i}]`, problema: `cores redundantes ${palList[a]} ≈ ${palList[b]}` });
          }
        }
      }
      // Papéis semânticos: "fundo escuro" precisa ser escuro de fato,
      // "fundo claro" claro de fato, texto legível sobre ao menos um.
      if (pal.fundo_escuro && luminance(pal.fundo_escuro) > 0.2) {
        issues.push({ campo: `cores.propostas[${i}].cores.fundo_escuro`, problema: `${pal.fundo_escuro} claro demais p/ fundo escuro` });
      }
      if (pal.fundo_claro && luminance(pal.fundo_claro) < 0.55) {
        issues.push({ campo: `cores.propostas[${i}].cores.fundo_claro`, problema: `${pal.fundo_claro} escuro demais p/ fundo claro` });
      }
      if (pal.texto && pal.fundo_claro && pal.fundo_escuro
        && Math.max(contrastRatio(pal.texto, pal.fundo_claro), contrastRatio(pal.texto, pal.fundo_escuro)) < 3) {
        issues.push({ campo: `cores.propostas[${i}].cores.texto`, problema: `${pal.texto} ilegível sobre ambos os fundos` });
      }
      (Array.isArray(p.combinacoes) ? p.combinacoes : []).forEach((c, j) => {
        const co = c as Record<string, unknown>;
        for (const k of ["fundo", "titulos", "textos", "destaque"] as const) {
          // Referência estável: papel ("primaria") resolve p/ o HEX da paleta.
          const papel = typeof co[k] === "string" ? String(co[k]).trim().toLowerCase().replace(/\s+/g, "_") : "";
          const h = normHex(co[k]) || (papel in pal ? normHex(pal[papel]) : "");
          if (co[k] != null && co[k] !== null && !h) {
            issues.push({ campo: `cores.propostas[${i}].combinacoes[${j}].${k}`, problema: "hex inválido" });
          } else if (h && !hexes.has(h)) {
            issues.push({ campo: `cores.propostas[${i}].combinacoes[${j}].${k}`, problema: `${h} fora da paleta da proposta` });
          }
        }
        const bg = normHex(co.fundo);
        for (const k of ["titulos", "textos"] as const) {
          const h = normHex(co[k]);
          if (bg && h && contrastRatio(h, bg) < 3) {
            issues.push({ campo: `cores.propostas[${i}].combinacoes[${j}].${k}`, problema: `contraste ${contrastRatio(h, bg).toFixed(1)}:1 < 3:1` });
          }
        }
      });
      // Inteligência perceptual (OKLCH): hierarquia, profundidade,
      // competição cromática e neutros falsos — complemento da curadoria.
      if (typeof p.desalinhada === "string" && p.desalinhada) {
        issues.push({ campo: `cores.propostas[${i}]`, problema: String(p.desalinhada) });
      }
      for (const ach of perceptualIssues(pal)) {
        issues.push({ campo: `cores.propostas[${i}]`, problema: ach });
      }
      const rec = Number(cores.recomendada);
      if (!Number.isInteger(rec) || rec < 0 || rec >= cprops.length) {
        issues.push({ campo: "cores.recomendada", problema: "índice fora das propostas" });
      }
    });
  }

  // 4) Fontes na allowlist do editor
  for (const k of ["titulo", "texto"] as const) {
    const f = fontes[k];
    if (typeof f === "string" && !(ART_FONTS as readonly string[]).includes(f)) {
      issues.push({ campo: `fontes.${k}`, problema: `"${f}" fora da allowlist do editor` });
    }
  }

  // 4b) Propostas tipográficas (schema v4) — famílias reais, direções
  // distintas, pesos existentes na família, itálico só onde existe.
  const props = Array.isArray(fontes.propostas)
    ? (fontes.propostas as Record<string, unknown>[]).filter((p) => p && typeof p === "object")
    : [];
  if (kit.schema_v === "v4" || props.length) {
    if (!props.length) {
      issues.push({ campo: "fontes.propostas", problema: "vazio — 3 direções tipográficas esperadas" });
    } else {
      if (props.length < 2) {
        issues.push({ campo: "fontes.propostas", problema: "menos de 2 propostas — esperadas 3" });
      }
      const pares = props.map((p) => `${String(p.titulo ?? "")}|${String(p.texto ?? "")}`);
      if (new Set(pares).size !== pares.length) {
        issues.push({ campo: "fontes.propostas", problema: "propostas duplicadas (mesmo par de famílias)" });
      }
      if (new Set(props.map((p) => String(p.titulo ?? ""))).size === 1 && props.length > 1) {
        issues.push({ campo: "fontes.propostas", problema: "todas usam a mesma família de título — direções precisam divergir" });
      }
      props.forEach((p, i) => {
        const specs: { nome: string; spec: ReturnType<typeof fontSpec> }[] = [];
        for (const k of ["titulo", "texto"] as const) {
          const nome = typeof p[k] === "string" ? String(p[k]).trim() : "";
          if (!nome) {
            if (k === "titulo") issues.push({ campo: `fontes.propostas[${i}].titulo`, problema: "família ausente" });
            continue; // texto vazio/null = sistema de família única (válido)
          }
          const spec = fontSpec(nome);
          if (!spec) {
            issues.push({ campo: `fontes.propostas[${i}].${k}`, problema: `"${nome}" fora do catálogo` });
          } else {
            specs.push({ nome, spec });
            const pedidos = parseWeightRange((p.pesos as Record<string, unknown> | undefined)?.[k]);
            const fora = pedidos.filter((w) => !spec.pesos_familia.includes(w));
            if (fora.length) {
              issues.push({ campo: `fontes.propostas[${i}].pesos.${k}`, problema: `peso ${fora.join("/")} não existe em ${nome}` });
            }
          }
        }
        const blob = JSON.stringify(p.sistema ?? {}) + JSON.stringify(p.tratamentos ?? {});
        if (/it[aá]lic/i.test(blob) && specs.length && specs.every((x) => !x.spec?.italico)) {
          issues.push({ campo: `fontes.propostas[${i}].sistema`, problema: "tratamento pede itálico, mas nenhuma família da proposta o possui" });
        }
        // Por função: família sem itálico usada em itálico (ex.: Manrope
        // no subtítulo) e campos ausentes cobertos por padrão — o 1.4/0
        // uniforme do V13 era default, não decisão.
        for (const [rk, rv] of Object.entries((p.sistema ?? {}) as Record<string, unknown>)) {
          const s = parseSysSpec(rv);
          if (!s) continue;
          if (s.estilo === "itálico") {
            const sp = fontSpec(s.familia);
            if (sp && !sp.italico) {
              issues.push({ campo: `fontes.propostas[${i}].sistema.${rk}`, problema: `${s.familia} não possui itálico` });
            }
          }
          if (s.faltando?.length) {
            issues.push({ campo: `fontes.propostas[${i}].sistema.${rk}`, problema: `${s.faltando.join("/")} ausentes — padrão aplicado (não decisão)` });
          }
        }
        // Justificativa vazia ou só com adjetivos genéricos — a regra do
        // prompt ("conecta família→posicionamento") virada em cheque.
        const just = typeof p.justificativa === "string" ? p.justificativa.trim() : "";
        if (just && (just.length < 40 || GENERIC_JUST.test(just))) {
          issues.push({ campo: `fontes.propostas[${i}].justificativa`, problema: "genérica — deve citar características tipográficas concretas" });
        }
      });
      const rec = Number(fontes.recomendada);
      if (!Number.isInteger(rec) || rec < 0 || rec >= props.length) {
        issues.push({ campo: "fontes.recomendada", problema: "índice fora das propostas" });
      }
    }
  }

  // 5) Preenchimento essencial
  if (!combinacoes.length) issues.push({ campo: "combinacoes", problema: "vazio — sem contextos de uso" });
  const da = (kit.direcao_arte ?? {}) as Record<string, unknown>;
  if (!Array.isArray(da.fazer) || !(da.fazer as unknown[]).length) {
    issues.push({ campo: "direcao_arte.fazer", problema: "vazio — aplicações positivas ausentes" });
  }

  // 6) Armadilhas de publicação específica escondidas na identidade
  for (const campo of ["fotografia", "linguagem_grafica", "ctas"] as const) {
    const v = da[campo];
    if (typeof v === "string" && SCENE_TRAP.test(v)) {
      const m = v.match(SCENE_TRAP)?.[0];
      issues.push({ campo: `direcao_arte.${campo}`, problema: `decisão de publicação na identidade: "${m}"` });
    }
  }
  // Cor saturada demais em papel de identidade (ex.: #FF7F00 "coral")
  for (const k of ["primaria", "secundaria", "destaque"] as const) {
    const v = cores[k];
    if (typeof v === "string" && HEX_RE.test(v)) {
      const r = parseInt(v.slice(1, 3), 16), g = parseInt(v.slice(3, 5), 16), b = parseInt(v.slice(5, 7), 16);
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if (max - min > 200 && max > 220) {
        issues.push({ campo: `cores.${k}`, problema: `${v} muito saturado — avaliar refinamento` });
      }
    }
  }
  for (const i of issues) i.sev = CRIT_PROBLEMA.test(i.problema) ? "critico" : "aviso";
  return issues;
}
