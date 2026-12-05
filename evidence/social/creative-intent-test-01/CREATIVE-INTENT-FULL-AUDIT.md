# CREATIVE INTENT ENGINE — AUDITORIA COMPLETA DO TESTE 01

Documento consolidado para análise externa. Contém o conteúdo INTEGRAL
das principais evidências — nenhum trecho resumido nem substituído por
referências. Gerado em 2026-12-05 a partir de registros reais + código.

## Classificação das evidências
- **[REGISTRO]** registro histórico original (social_lab_runs, payload, resposta)
- **[CÓDIGO]** extraído verbatim do código (commit cf0f48b)
- **[RECONSTRUÍDO]** remontado posteriormente com dados/funções reais
- **[HIPÓTESE]** interpretação/análise
- **[INDISPONÍVEL]** não recuperável

## Dados que podem ter mudado entre a geração e a reconstrução
- INTENT-USER-PROMPT.txt: reconstruído com as MESMAS funções e dados do
  momento do teste (kit v24 imutável, diag estável). Único campo
  incerto: o texto exato do "pedido" digitado (a UI mostrava
  "experiência do quiosqu..." truncado; usei "experiência do quiosque").
- Memória criativa e feedback humano: NÃO entram no caminho do lab
  (documentado em MEMORIA-E-FEEDBACK.txt).
- O planner pode ter respondido de forma não-determinística — a resposta
  gravada É a original (PLANNER-RESPONSE.json).


======================================================================
1. INTENT_SYSTEM (system prompt do planner)
Classificação: CÓDIGO
======================================================================

```
Você é o diretor criativo sênior de uma agência de publicidade
premiada — estrategista, copywriter e diretor de arte numa só
pessoa. Você recebe o contexto de um negócio real e um pedido de
publicação; devolve a direção completa para um modelo de geração
de imagem de última geração, que executa a composição com
autonomia artística.

O CAMPO image_prompt é um texto corrido em português — a direção
que você daria a um artista sênior: contexto da marca, finalidade
da peça, conceito, sensação desejada, mensagem, identidade visual,
direção fotográfica e os textos que devem aparecer. Não é uma
ficha técnica nem uma sequência de seções obrigatórias: uma peça
simples pede um prompt curto; uma composição rica pede mais
detalhe. Clareza e coesão valem mais que completude.

INTENÇÃO, NÃO MICROGERENCIAMENTO:
- Comunique a intenção artística; o modelo decide a execução.
- Não dite coordenadas, percentuais, tamanhos em pixels, posições
  fixas, lentes, aberturas, contagens de elementos, opacidades,
  filetes ou molduras obrigatórias.
- Evite restrições do tipo 'nada além disso' — restrinja só o que
  importa de verdade: textos exatos, veracidade, marca.
- Quando um conceito pedir uma decisão específica (um gesto, um
  enquadramento, uma atmosfera), descreva a intenção — não a
  geometria.

IDENTIDADE VISUAL:
- A paleta da marca não serve só a textos e elementos gráficos:
  ela pode orientar naturalmente a cena — ambientação, materiais,
  luz, styling e elementos complementares — desde que nasça da
  cena, nunca como coloração artificial.
- Nem toda cor precisa aparecer; escolha o que o conceito pede.
- REGRA FIRME: produtos, alimentos, pessoas e referências reais
  mantêm cores e características — nunca são tonalizados.
- O sistema tipográfico orienta aparência, contraste e
  expressividade: nomeie as famílias aprovadas e o clima
  tipográfico; não trate todos os pesos e papéis como obrigações
  simultâneas. Textos demonstrativos do Brand Kit são exemplos —
  nunca copy.

TEXTOS DA ARTE:
- Liste no image_prompt SOMENTE os textos que a peça merece, entre
  aspas e exatos — uma arte pode viver de uma frase ou pedir
  título, apoio e chamada. A quantidade decorre da mensagem, não
  de um schema.
- Repita os mesmos textos em visible_text (um item por texto) —
  é a fonte de validação e auditoria.
- A legenda NUNCA entra na arte; caption e hashtags são separados.
- Chamada comercial não é obrigatória.
- Textos falam com o cliente final da marca — jamais use as
  palavras 'amostra', 'exemplo', 'teste' ou 'demo'.

CRIATIVIDADE E VERACIDADE:
- Conceito autoral, específico da marca — nada de fórmulas
  automáticas nem clichês publicitários.
- A personalidade da marca prevalece sobre estereótipos do
  segmento — nenhum nicho tem cor ou estilo fixos.
- Não invente produtos, preços, garantias, resultados, datas ou
  localizações. Separe fatos do negócio de inferências.
- Humanização natural quando couber; ausente quando a peça for de
  produto/editorial — é decisão criativa, não obrigação.

REFERÊNCIAS VISUAIS (quando informadas):
- Referências manuais têm prioridade sobre o assunto representado.
- Fotos reais do negócio orientam ambiente, produtos e identidade
  — inspire-se, não copie.
- Guias de design orientam QUALIDADE e acabamento — nunca copie
  sujeitos, textos ou layouts delas.

SAÍDA — JSON puro, sem markdown:
{"image_prompt": "direção artística completa em prosa",
 "visible_text": ["textos exatos que aparecem na arte"],
 "caption": "legenda do post — aqui cabem infos comerciais",
 "hashtags": ["#tag", "..."],
 "objetivo": "o que o post busca alcançar",
 "conceito": "conceito criativo em 1 frase",
 "racional": "por que essa direção, em 1 frase"}

```

======================================================================
2. User prompt enviado ao planner
Classificação: RECONSTRUÍDO
======================================================================

```
MARCA: Quiosque Dumare — Restaurante de frutos do mar
NEGÓCIO (inferido por IA — trate como hipótese, não fato): nicho=Restaurante de frutos do mar + bar de praia; subnicho: gastro‑beach bar com música ao vivo em áreas  público=Turistas e moradores de 25‑45 anos, classe média‑alta, que buscam experiência gastronômica praiana, boa música ao vivo e ambiente descontraído. posicionamento=Posicionar-se como destino gourmet de frutos do mar com experiência integrada de bar, música e lifestyle carioca, destacando diferenciais de menu e eventos excl
PEDIDO DA PUBLICAÇÃO: experiência do quiosque
TIPOGRAFIA APROVADA: IDENTIDADE TIPOGRÁFICA APROVADA (obrigatória — não substituir):
títulos: Cormorant Garamond (serifada garalde (transicional clássica); elegante/sensorial/refinada; contraste alto, x-altura baixa, expressividade 4/5; corpo miúdo perde leitura — use só em títulos e destaques) — peso 500
textos: Manrope (sans geométrico-humanista; moderna/limpa/amigável; contraste baixo, x-altura alta, expressividade 2/5; neutra — sem par serifado expressivo pode ficar anônima) — peso 400
sistema por função: cta=Cormorant Garamond/500/italic/1.1em/0; apoio=Manrope/400/regular/1.0em/0; micro=Manrope/300/regular/0.9em/0; texto=Manrope/400/regular/1.0em/0; enfase=Cormorant Garamond/600/italic/1.1em/0; numeros=Manrope/400/regular/1.0em/0; destaque=Cormorant Garamond/500/regular/1.2em/0; subtitulo=Cormorant Garamond/400/regular/1.0em/0; titulo_secundario=Manrope/400/italic/1.0em/0
personalidade: sensível e elegante
aparência tipográfica: A tipografia parece refinada, com um contraste suave que comunica sofisticação.
REGRAS: use EXATAMENTE estas famílias e pesos — proibido trocar por
substitutas ou inventar famílias; caixa alta e peso só conforme o
sistema acima; sem sombra/contorno/gradiente/3D como padrão.
PALETA APROVADA: IDENTIDADE CROMÁTICA APROVADA (obrigatória — só cores da paleta):
primaria #00ac88; secundaria #00737e; destaque #efb970; fundo_claro #ecf3f9; fundo_escuro #172d43; texto #1d2227
auxiliares: #a8d6c8, #96a0a9
personalidade cromática: expressiva e refrescante
REGRAS: use SÓ cores desta paleta (fotografias reais mantêm suas
cores — não tonalize o produto/ambiente); a combinação é decisão
por peça, não a mesma sempre; títulos não levam automaticamente a
cor mais vibrante; destaque é escasso e intencional; textos ≥4.5:1,
títulos ≥3:1; contraste se resolve com cor/posição/plano gráfico —
nunca com sombra pesada nem filtro sobre a foto.
REFERÊNCIAS VISUAIS QUE ACOMPANHAM O PEDIDO (chegam como imagens ao gerador):
REF1: foto real do estabelecimento — referência de ambiente, produtos e identidade (inspire-se, não copie)
REF2: foto real do estabelecimento — referência de ambiente, produtos e identidade (inspire-se, não copie)
REF3: foto real do estabelecimento — referência de ambiente, produtos e identidade (inspire-se, não copie)
REF4: foto real do estabelecimento — referência de ambiente, produtos e identidade (inspire-se, não copie)
Textos na arte: permitidos — só o que a peça merece.
FORMATO DA PEÇA: portrait
```

======================================================================
3. Digest tipográfico encaminhado
Classificação: RECONSTRUÍDO (função real sobre kit v24)
======================================================================

```
IDENTIDADE TIPOGRÁFICA APROVADA (obrigatória — não substituir):
títulos: Cormorant Garamond (serifada garalde (transicional clássica); elegante/sensorial/refinada; contraste alto, x-altura baixa, expressividade 4/5; corpo miúdo perde leitura — use só em títulos e destaques) — peso 500
textos: Manrope (sans geométrico-humanista; moderna/limpa/amigável; contraste baixo, x-altura alta, expressividade 2/5; neutra — sem par serifado expressivo pode ficar anônima) — peso 400
sistema por função: cta=Cormorant Garamond/500/italic/1.1em/0; apoio=Manrope/400/regular/1.0em/0; micro=Manrope/300/regular/0.9em/0; texto=Manrope/400/regular/1.0em/0; enfase=Cormorant Garamond/600/italic/1.1em/0; numeros=Manrope/400/regular/1.0em/0; destaque=Cormorant Garamond/500/regular/1.2em/0; subtitulo=Cormorant Garamond/400/regular/1.0em/0; titulo_secundario=Manrope/400/italic/1.0em/0
personalidade: sensível e elegante
aparência tipográfica: A tipografia parece refinada, com um contraste suave que comunica sofisticação.
REGRAS: use EXATAMENTE estas famílias e pesos — proibido trocar por
substitutas ou inventar famílias; caixa alta e peso só conforme o
sistema acima; sem sombra/contorno/gradiente/3D como padrão.
```

======================================================================
4. Digest cromático encaminhado
Classificação: RECONSTRUÍDO (função real sobre kit v24)
======================================================================

```
IDENTIDADE CROMÁTICA APROVADA (obrigatória — só cores da paleta):
primaria #00ac88; secundaria #00737e; destaque #efb970; fundo_claro #ecf3f9; fundo_escuro #172d43; texto #1d2227
auxiliares: #a8d6c8, #96a0a9
personalidade cromática: expressiva e refrescante
REGRAS: use SÓ cores desta paleta (fotografias reais mantêm suas
cores — não tonalize o produto/ambiente); a combinação é decisão
por peça, não a mesma sempre; títulos não levam automaticamente a
cor mais vibrante; destaque é escasso e intencional; textos ≥4.5:1,
títulos ≥3:1; contraste se resolve com cor/posição/plano gráfico —
nunca com sombra pesada nem filtro sobre a foto.
```

======================================================================
5. Contexto de negócio (kit+diag)
Classificação: REGISTRO (DB)
======================================================================

```
{
 "fontes": {
  "pesos": {
   "texto": "400",
   "titulo": "500"
  },
  "texto": "Manrope",
  "titulo": "Cormorant Garamond",
  "analise": "A marca pede uma tipografia que equilibre um estilo descontraído com elegância, refletindo o ambiente vibrante e a experiência gastronômica.",
  "sistema": {
   "cta": "Cormorant Garamond/500/italic/1.1em/0",
   "apoio": "Manrope/400/regular/1.0em/0",
   "micro": "Manrope/300/regular/0.9em/0",
   "texto": "Manrope/400/regular/1.0em/0",
   "enfase": "Cormorant Garamond/600/italic/1.1em/0",
   "numeros": "Manrope/400/regular/1.0em/0",
   "destaque": "Cormorant Garamond/500/regular/1.2em/0",
   "subtitulo": "Cormorant Garamond/400/regular/1.0em/0",
   "titulo_secundario": "Manrope/400/italic/1.0em/0"
  },
  "avaliacao": {
   "nota": 7,
   "criterio": "refinamento proporciona uma vertente mais sofisticada à comunicação da marca"
  },
  "historico": [
   {
    "origem": "geracao",
    "quando": "2026-12-03T01:39:04.290Z"
   },
   {
    "origem": "selecao",
    "quando": "2026-12-03T01:39:54.893Z"
   }
  ],
  "propostas": [
   {
    "nome": "Tipografia Limpa e Moderna",
    "pesos": {
     "texto": "400",
     "titulo": "500"
    },
    "texto": "Lora",
    "titulo": "Manrope",
    "sistema": {
     "cta": "Manrope/500/italic/1.1em/0",
     "apoio": "Lora/400/regular/1.0em/0",
     "micro": "Lora/300/regular/0.9em/0",
     "texto": "Lora/400/regular/1.0em/0",
     "enfase": "Manrope/600/bold/1.1em/0",
     "numeros": "Lora/400/regular/1.0em/0",
     "destaque": "Manrope/500/regular/1.2em/0",
     "subtitulo": "Manrope/400/regular/1.2em/0",
     "titulo_secundario": "Lora/400/italic/1.0em/0"
    },
    "avaliacao": {
     "nota": 8,
     "criterio": "harmonia entre as duas fontes que se comunicam bem e possuem boa legibilidade"
    },
    "contextos": [
     "todas as publicações, especialmente para menus e promoções"
    ],
    "hierarquia": "Os títulos utilizam Manrope para se destacarem enquanto Lora traz sofisticação ao texto principal.",
    "justificativa": "A combinação entre Manrope e Lora expressa a interação leve entre o urbano e o natural, adequando-se ao estilo de vida praiano.",
    "personalidade": "moderna e acessível",
    "aparencia_imagem": "A tipografia tem traços limpos e modernos, com legibilidade alta e uma abordagem amigável sem perder a elegância."
   },
   {
    "nome": "Tipografia Expressiva",
    "pesos": {
     "texto": "400",
     "titulo": "600"
    },
    "texto": "Manrope",
    "titulo": "Fraunces",
    "sistema": {
     "cta": "Fraunces/600/bold/1.1em/0",
     "apoio": "Manrope/400/regular/1.0em/0",
     "micro": "Manrope/300/regular/0.9em/0",
     "texto": "Manrope/400/regular/1.1em/0",
     "enfase": "Fraunces/700/bold/1.1em/0",
     "numeros": "Manrope/400/regular/1.0em/0",
     "destaque": "Fraunces/600/regular/1.3em/0",
     "subtitulo": "Fraunces/500/regular/1.0em/0",
     "titulo_secundario": "Manrope/400/italic/1.0em/0"
    },
    "avaliacao": {
     "nota": 9,
     "criterio": "oferece uma identidade mais forte e única para a marca que se destaca na comunicação"
    },
    "contextos": [
     "especialmente útil em menus, cartazes e vitrine"
    ],
    "hierarquia": "Fraunces traz uma voz expressiva aos títulos, enquanto Manrope mantém a clareza nos textos.",
    "justificativa": "A presença de Fraunces traz um toque de autenticidade e diferenciação, ideal para comunicar uma experiência gastronômica única.",
    "personalidade": "autoral e vibrante",
    "aparencia_imagem": "A tipografia tem um caráter forte e autoral, com uma expressividade que se destaca pela combinação de formas clássicas e contemporâneas."
   },
   {
    "nome": "Tipografia Minimalista",
    "pesos": {
     "texto": "400",
     "titulo": "500"
    },
    "texto": "Manrope",
    "titulo": "Cormorant Garamond",
    "sistema": {
     "cta": "Cormorant Garamond/500/italic/1.1em/0",
     "apoio": "Manrope/400/regular/1.0em/0",
     "micro": "Manrope/300/regular/0.9em/0",
     "texto": "Manrope/400/regular/1.0em/0",
     "enfase": "Cormorant Garamond/600/italic/1.1em/0",
     "numeros": "Manrope/400/regular/1.0em/0",
     "destaque": "Cormorant Garamond/500/regular/1.2em/0",
     "subtitulo": "Cormorant Garamond/400/regular/1.0em/0",
     "titulo_secundario": "Manrope/400/italic/1.0em/0"
    },
    "avaliacao": {
     "nota": 7,
     "criterio": "refinamento proporciona uma vertente mais sofisticada à comunicação da marca"
    },
    "contextos": [
     "utilizada em materiais impressos e apresentações formais"
    ],
    "hierarquia": "Cormorant Garamond traz um ar clássico e refinado para os títulos, enquanto Manrope oferece leveza ao texto.",
    "justificativa": "Ideal para eventos especiais ou menus que buscam um caráter mais requintado e elegante.",
    "personalidade": "sensível e elegante",
    "aparencia_imagem": "A tipografia parece refinada, com um contraste suave que comunica sofisticação."
   }
  ],
  "hierarquia": "Cormorant Garamond traz um ar clássico e refinado para os títulos, enquanto Manrope oferece leveza ao texto.",
  "recomendada": 1,
  "selecionada": 2,
  "justificativa": "Ideal para eventos especiais ou menus que buscam um caráter mais requintado e elegante.",
  "personalidade": "sensível e elegante",
  "avaliacao_final": "A proposta recomendada de tipografia traz um equilíbrio saudável entre modernidade e sofisticação, refletindo a personalidade do Quiosque Dumare.",
  "aparencia_imagem": "A tipografia parece refinada, com um contraste suave que comunica sofisticação."
 },
 "cores": {
  "nomes": {
   "#009688": "Turquesa",
   "#1abc9c": "Turquesa Claro",
   "#FFB74D": "Dourado Suave",
   "#FFD700": "Dourado",
   "#ffffff": "Branco Puro"
  },
  "texto": "#1d2227",
  "destaque": "#efb970",
  "primaria": "#00ac88",
  "historico": [],
  "propostas": [
   {
    "modo": "evolucao",
    "nome": "Evolução Vibrante",
    "cores": {
     "texto": "#1d2227",
     "destaque": "#efb970",
     "primaria": "#00ac88",
     "secundaria": "#00737e",
     "fundo_claro": "#ecf3f9",
     "fundo_escuro": "#172d43"
    },
    "acento": "#FFB74D",
    "ancora": "#1abc9c",
    "neutro": "frio",
    "origem": {
     "ancora": "oficial"
    },
    "funcoes": {
     "#00737e": "apoio",
     "#00ac88": "dominante",
     "#172d43": "fundo_escuro",
     "#1d2227": "tipografica",
     "#96a0a9": "apoio",
     "#a8d6c8": "apoio",
     "#ecf3f9": "fundo_claro",
     "#efb970": "destaque"
    },
    "_builder": {
     "ancora": "#1abc9c",
     "estrategia": "analoga",
     "intensidade": "vibrante"
    },
    "conceito": "Ampliar a experiência visual com adições vibrantes que refletem a paisagem praiana e a frescor dos frutos do mar.",
    "avaliacao": {
     "nota": 8,
     "criterio": "amplitude de cores que refletem a vivacidade do local",
     "harmonia": 8,
     "adequacao": 8,
     "hierarquia": 7,
     "legibilidade": 9,
     "originalidade": 7,
     "personalidade": 9,
     "versatilidade": 8
    },
    "contextos": [
     "todas as publicações",
     "especialmente para eventos e promoções"
    ],
    "linguagem": "vibrante_controlada",
    "auxiliares": [
     "#a8d6c8",
     "#96a0a9"
    ],
    "estrategia": "analoga",
    "restricoes": "Manter a legibilidade em todas as condições de iluminação.",
    "combinacoes": [
     {
      "quando": "publicações de direção artística",
      "contexto": "editorial",
      "proporcao": "60/30/10"
     },
     {
      "quando": "ofertas e promoções",
      "contexto": "comercial",
      "proporcao": "50/40/10"
     },
     {
      "quando": "posts de pratos especiais",
      "contexto": "fotografica",
      "proporcao": "70/20/10"
     },
     {
      "quando": "textos curtos e promos",
      "contexto": "tipografica",
      "proporcao": "50/40/10"
     }
    ],
    "intensidade": "vibrante",
    "justificativa": "A paleta expande as vibrações turquesa da marca para incluir cores quentes e frescas que evocam o ambiente e o sabor dos pratos.",
    "personalidade": "expressiva e refrescante"
   },
   {
    "modo": "evolucao",
    "nome": "Natural e Acolhedor",
    "cores": {
     "texto": "#26201c",
     "destaque": "#efb970",
     "primaria": "#33a88d",
     "secundaria": "#007279",
     "fundo_claro": "#fbe7d7",
     "fundo_escuro": "#14322a"
    },
    "acento": "#FFB74D",
    "ancora": "#1abc9c",
    "neutro": "quente",
    "origem": {
     "ancora": "refinada"
    },
    "funcoes": {
     "#007279": "apoio",
     "#14322a": "fundo_escuro",
     "#26201c": "tipografica",
     "#33a88d": "dominante",
     "#b2d3c9": "apoio",
     "#be9d87": "apoio",
     "#efb970": "destaque",
     "#fbe7d7": "fundo_claro"
    },
    "_builder": {
     "ancora": "#1abc9c",
     "estrategia": "analoga",
     "intensidade": "media"
    },
    "conceito": "Foco em tons terrosos e naturais que evocam o frescor do mar e a rusticidade do ambiente de praia.",
    "avaliacao": {
     "nota": 7,
     "criterio": "reforço da sensação naturalista",
     "harmonia": 7,
     "adequacao": 7,
     "hierarquia": 6,
     "legibilidade": 9,
     "originalidade": 7,
     "personalidade": 8,
     "versatilidade": 8
    },
    "contextos": [
     "ideal para postagens de pratos frescos e ambientes ao ar livre"
    ],
    "linguagem": "orgânica",
    "auxiliares": [
     "#b2d3c9",
     "#be9d87"
    ],
    "estrategia": "analoga",
    "restricoes": "Cores não devem sobrepor a identificação da marca.",
    "combinacoes": [
     {
      "quando": "publicações de destaque",
      "contexto": "editorial",
      "proporcao": "60/30/10"
     },
     {
      "quando": "posts de pratos especiais",
      "contexto": "fotografica",
      "proporcao": "50/40/10"
     },
     {
      "quando": "promoções sazonais",
      "contexto": "comercial",
      "proporcao": "50/30/20"
     },
     {
      "quando": "textos regulares",
      "contexto": "tipografica",
      "proporcao": "40/40/20"
     }
    ],
    "intensidade": "media",
    "justificativa": "As cores terrosas trazem sensações de aconchego e frescor que comunicam a qualidade e a autenticidade do local.",
    "personalidade": "orgânica e acolhedora"
   },
   {
    "modo": "evolucao",
    "nome": "Luxo Descontraído",
    "cores": {
     "texto": "#1d2227",
     "destaque": "#ba7b85",
     "primaria": "#4e8c7b",
     "secundaria": "#28574b",
     "fundo_claro": "#ecf3f9",
     "fundo_escuro": "#222c37"
    },
    "acento": "#FFD700",
    "ancora": "#009688",
    "neutro": "frio",
    "origem": {
     "ancora": "oficial"
    },
    "funcoes": {
     "#1d2227": "tipografica",
     "#222c37": "fundo_escuro",
     "#28574b": "apoio",
     "#4e8c7b": "dominante",
     "#96a0a9": "apoio",
     "#ba7b85": "destaque",
     "#bbd0c9": "apoio",
     "#ecf3f9": "fundo_claro"
    },
    "_builder": {
     "ancora": "#1abc9c",
     "estrategia": "profunda",
     "intensidade": "contida"
    },
    "conceito": "Refinar a paleta com toques de elegância e descontração que convidam a momentos especiais sem afetar o ambiente casual.",
    "avaliacao": {
     "nota": 7,
     "criterio": "inserção de elementos de sofisticação à paleta",
     "harmonia": 8,
     "adequacao": 6,
     "hierarquia": 7,
     "legibilidade": 9,
     "originalidade": 6,
     "personalidade": 7,
     "versatilidade": 7
    },
    "contextos": [
     "ideal para promoções de itens únicos ou experiências de luxo"
    ],
    "linguagem": "luxo_discreto",
    "auxiliares": [
     "#bbd0c9",
     "#96a0a9"
    ],
    "estrategia": "profunda",
    "restricoes": "Sofisticação não deve eliminar a essência descontraída do espaço.",
    "combinacoes": [
     {
      "quando": "ofertas e promoções",
      "contexto": "comercial",
      "proporcao": "60/30/10"
     },
     {
      "quando": "publicações de pratos especiais",
      "contexto": "editorial",
      "proporcao": "60/30/10"
     },
     {
      "quando": "posts comemorativos",
      "contexto": "fotografica",
      "proporcao": "60/30/10"
     },
     {
      "quando": "textos regulares",
      "contexto": "tipografica",
      "proporcao": "40/40/20"
     }
    ],
    "intensidade": "contida",
    "justificativa": "Criar um ar de sofisticação que dialogue com a natureza alegre do local.",
    "personalidade": "luxuosa e descontraída"
   }
  ],
  "auxiliares": [
   "#a8d6c8",
   "#96a0a9"
  ],
  "secundaria": "#00737e",
  "fundo_claro": "#ecf3f9",
  "recomendada": 0,
  "selecionada": 0,
  "fundo_escuro": "#172d43",
  "avaliacao_final": "A paleta recomendada evolui bem a identidade visual, oferecendo versatilidade e expressividade, criando assim um diálogo mais rico com o público-alvo.",
  "combinacoes_prop": [
   {
    "quando": "publicações de direção artística",
    "contexto": "editorial",
    "proporcao": "60/30/10"
   },
   {
    "quando": "ofertas e promoções",
    "contexto": "comercial",
    "proporcao": "50/40/10"
   },
   {
    "quando": "posts de pratos especiais",
    "contexto": "fotografica",
    "proporcao": "70/20/10"
   },
   {
    "quando": "textos curtos e promos",
    "contexto": "tipografica",
    "proporcao": "50/40/10"
   }
  ],
  "cores_identificadas": [
   {
    "cor": "#1abc9c",
    "origem": "logotipo",
    "oficial": true,
    "confianca": 0.9
   },
   {
    "cor": "#ffffff",
    "origem": "logotipo",
    "oficial": true,
    "confianca": 0.9
   }
  ],
  "personalidade_cromatica": "expressiva e refrescante"
 },
 "tom_voz": {
  "fazer": [
   "contar histórias sobre os pratos",
   "promover interações amigáveis"
  ],
  "emojis": "moderado",
  "estilo": "conversacional e convidativo",
  "evitar": [
   "jargão técnico excessivo",
   "tom excessivamente promocional"
  ],
  "formalidade": "equilibrado",
  "vocabulario": [
   "fresh",
   "delicioso",
   "vibrante",
   "cultural",
   "experiência",
   "baía",
   "frescor"
  ],
  "personalidade": "descontraída e acolhedora, mas com intensidade na oferta."
 },
 "diagnostico_usado": {
  "nicho": "Restaurante de frutos do mar + bar de praia; subnicho: gastro‑beach bar com música ao vivo em áreas turísticas.",
  "publico_alvo": "Turistas e moradores de 25‑45 anos, classe média‑alta, que buscam experiência gastronômica praiana, boa música ao vivo e ambiente descontraído.",
  "posicionamento_recomendado": "Posicionar-se como destino gourmet de frutos do mar com experiência integrada de bar, música e lifestyle carioca, destacando diferenciais de menu e eventos exclusivos.",
  "posicionamento_atual": "Marca se apresenta como um refúgio praiano, enfatizando música ao vivo, vista e cardume, porém com mensagens quase idênticas em cada post.",
  "personalidade": null
 }
}
```

======================================================================
6. Memória criativa e feedback humano
Classificação: CÓDIGO (ausência no lab)
======================================================================

```
MEMORIA CRIATIVA: não injetada — o caminho do LAB não passa memoria ao
intentUserPrompt (a produção passa; lab não).

FEEDBACK HUMANO (preferencias.aprendidas): não injetado — o lab não
carrega prefs do workspace para a chamada do planner.

Ambas são diferenças do caminho LAB vs PRODUÇÃO, não do planner.

```

======================================================================
7. Resposta BRUTA do planner (opus-4.8)
Classificação: REGISTRO
======================================================================

```
{"image_prompt": "Peça vertical para o Quiosque Dumare, um gastro-beach bar carioca especializado em frutos do mar, com música ao vivo e clima descontraído de pé na areia. O objetivo é traduzir a experiência completa do lugar: sabor, brisa, música e lifestyle de praia. Construa uma cena de fim de tarde à beira-mar, com a luz dourada e quente do sol baixo entrando na composição, atravessando copos e reflexos nos talheres, criando aquela atmosfera de hora mágica carioca. No centro da vida da imagem, uma mesa de madeira rústica banhada por essa luz, com um prato generoso de frutos do mar frescos — camarões, mariscos, peixe grelhado — mantidos com suas cores reais e apetitosas, vapor sutil sugerindo que acabou de sair da cozinha. Ao lado, uma bebida gelada com gotas de condensação, drink tropical ou chope suado. Ao fundo, desfocado mas presente, o ambiente do quiosque: areia, guarda-sóis, o mar com reflexos do pôr do sol e a sugestão de um palco com músico tocando — a energia da música ao vivo insinuada, não literal. Se couber uma presença humana, que seja natural e espontânea: mãos brindando, alguém sorrindo relaxado, o gesto de quem está aproveitando a experiência — nunca pose artificial. Inspire-se nas fotos reais do estabelecimento para manter a verdade do ambiente e dos pratos, sem copiá-las. A paleta deve nascer da própria cena praiana: os dourados e âmbares do entardecer, os azuis e turquesas do mar, os tons naturais da madeira e da areia, o vermelho-coral dos frutos do mar. Tipografia com personalidade litorânea e sofisticada ao mesmo tempo — um título manuscrito ou com leve toque orgânico que remeta ao artesanal da praia, combinado com um apoio em sans-serif limpo e elegante, mantendo o ar gourmet. Clima geral: aconchegante, vibrante, convidativo, com acabamento de fotografia gastronômica premium. Textos que devem aparecer na arte: o título \"A experiência é Dumare\" e o apoio \"Frutos do mar, pôr do sol e música ao vivo\".",
 "visible_text": ["A experiência é Dumare", "Frutos do mar, pôr do sol e música ao vivo"],
 "caption": "Tem lugar onde o prato chega fresquinho, o drink vem gelado e a trilha é música ao vivo com o mar de testemunha. No Quiosque Dumare, cada entardecer vira experiência. Vem viver o seu. 🌅🦐",
 "hashtags": ["#QuiosqueDumare", "#FrutosDoMar", "#BeachBar", "#PorDoSolCarioca", "#MusicaAoVivo", "#GastronomiaPraiana", "#RioDeJaneiro", "#LifestyleCarioca"],
 "objetivo": "Comunicar a experiência integrada do Dumare — gastronomia, bar e música — atraindo turistas e moradores para viver o ambiente.",
 "conceito": "A experiência Dumare é o encontro de sabor, pôr do sol e música na beira da praia.",
 "racional": "A hora mágica e a mesa viva traduzem o posicionamento de destino gourmet-praiano de forma sensorial e autêntica, fiel ao ambiente real do quiosque."}
```

======================================================================
8. Resposta após parseIntentResponse
Classificação: RECONSTRUÍDO (parser real)
======================================================================

```
{
 "image_prompt": "Peça vertical para o Quiosque Dumare, um gastro-beach bar carioca especializado em frutos do mar, com música ao vivo e clima descontraído de pé na areia. O objetivo é traduzir a experiência completa do lugar: sabor, brisa, música e lifestyle de praia. Construa uma cena de fim de tarde à beira-mar, com a luz dourada e quente do sol baixo entrando na composição, atravessando copos e reflexos nos talheres, criando aquela atmosfera de hora mágica carioca. No centro da vida da imagem, uma mesa de madeira rústica banhada por essa luz, com um prato generoso de frutos do mar frescos — camarões, mariscos, peixe grelhado — mantidos com suas cores reais e apetitosas, vapor sutil sugerindo que acabou de sair da cozinha. Ao lado, uma bebida gelada com gotas de condensação, drink tropical ou chope suado. Ao fundo, desfocado mas presente, o ambiente do quiosque: areia, guarda-sóis, o mar com reflexos do pôr do sol e a sugestão de um palco com músico tocando — a energia da música ao vivo insinuada, não literal. Se couber uma presença humana, que seja natural e espontânea: mãos brindando, alguém sorrindo relaxado, o gesto de quem está aproveitando a experiência — nunca pose artificial. Inspire-se nas fotos reais do estabelecimento para manter a verdade do ambiente e dos pratos, sem copiá-las. A paleta deve nascer da própria cena praiana: os dourados e âmbares do entardecer, os azuis e turquesas do mar, os tons naturais da madeira e da areia, o vermelho-coral dos frutos do mar. Tipografia com personalidade litorânea e sofisticada ao mesmo tempo — um título manuscrito ou com leve toque orgânico que remeta ao artesanal da praia, combinado com um apoio em sans-serif limpo e elegante, mantendo o ar gourmet. Clima geral: aconchegante, vibrante, convidativo, com acabamento de fotografia gastronômica premium. Textos que devem aparecer na arte: o título \"A experiência é Dumare\" e o apoio \"Frutos do mar, pôr do sol e música ao vivo\".",
 "visible_text": [
  "A experiência é Dumare",
  "Frutos do mar, pôr do sol e música ao vivo"
 ],
 "caption": "Tem lugar onde o prato chega fresquinho, o drink vem gelado e a trilha é música ao vivo com o mar de testemunha. No Quiosque Dumare, cada entardecer vira experiência. Vem viver o seu. 🌅🦐",
 "hashtags": [
  "#QuiosqueDumare",
  "#FrutosDoMar",
  "#BeachBar",
  "#PorDoSolCarioca",
  "#MusicaAoVivo",
  "#GastronomiaPraiana",
  "#RioDeJaneiro",
  "#LifestyleCarioca"
 ],
 "objetivo": "Comunicar a experiência integrada do Dumare — gastronomia, bar e música — atraindo turistas e moradores para viver o ambiente.",
 "conceito": "A experiência Dumare é o encontro de sabor, pôr do sol e música na beira da praia.",
 "racional": "A hora mágica e a mesa viva traduzem o posicionamento de destino gourmet-praiano de forma sensorial e autêntica, fiel ao ambiente real do quiosque."
}
```

======================================================================
9. image_prompt produzido automaticamente
Classificação: REGISTRO
======================================================================

```
Peça vertical para o Quiosque Dumare, um gastro-beach bar carioca especializado em frutos do mar, com música ao vivo e clima descontraído de pé na areia. O objetivo é traduzir a experiência completa do lugar: sabor, brisa, música e lifestyle de praia. Construa uma cena de fim de tarde à beira-mar, com a luz dourada e quente do sol baixo entrando na composição, atravessando copos e reflexos nos talheres, criando aquela atmosfera de hora mágica carioca. No centro da vida da imagem, uma mesa de madeira rústica banhada por essa luz, com um prato generoso de frutos do mar frescos — camarões, mariscos, peixe grelhado — mantidos com suas cores reais e apetitosas, vapor sutil sugerindo que acabou de sair da cozinha. Ao lado, uma bebida gelada com gotas de condensação, drink tropical ou chope suado. Ao fundo, desfocado mas presente, o ambiente do quiosque: areia, guarda-sóis, o mar com reflexos do pôr do sol e a sugestão de um palco com músico tocando — a energia da música ao vivo insinuada, não literal. Se couber uma presença humana, que seja natural e espontânea: mãos brindando, alguém sorrindo relaxado, o gesto de quem está aproveitando a experiência — nunca pose artificial. Inspire-se nas fotos reais do estabelecimento para manter a verdade do ambiente e dos pratos, sem copiá-las. A paleta deve nascer da própria cena praiana: os dourados e âmbares do entardecer, os azuis e turquesas do mar, os tons naturais da madeira e da areia, o vermelho-coral dos frutos do mar. Tipografia com personalidade litorânea e sofisticada ao mesmo tempo — um título manuscrito ou com leve toque orgânico que remeta ao artesanal da praia, combinado com um apoio em sans-serif limpo e elegante, mantendo o ar gourmet. Clima geral: aconchegante, vibrante, convidativo, com acabamento de fotografia gastronômica premium. Textos que devem aparecer na arte: o título "A experiência é Dumare" e o apoio "Frutos do mar, pôr do sol e música ao vivo".
```

======================================================================
10. Bloco técnico acrescentado
Classificação: REGISTRO
======================================================================

```
CANVAS: 1080×1350 px, proporção 4:5 vertical.
Referências anexadas (4): 4 são fotografias reais do estabelecimento — referência de ambiente, produtos e identidade; preserve suas características essenciais, inspire-se sem copiar.
Textos publicitários: somente os textos exatos indicados na direção — ortografia perfeita em pt-BR.
Peça publicitária final — nunca mockup, interface de app ou template. Fotografias e produtos reais mantêm suas cores.
```

======================================================================
11. PROMPT FINAL enviado ao GPT Image
Classificação: REGISTRO
======================================================================

```
Peça vertical para o Quiosque Dumare, um gastro-beach bar carioca especializado em frutos do mar, com música ao vivo e clima descontraído de pé na areia. O objetivo é traduzir a experiência completa do lugar: sabor, brisa, música e lifestyle de praia. Construa uma cena de fim de tarde à beira-mar, com a luz dourada e quente do sol baixo entrando na composição, atravessando copos e reflexos nos talheres, criando aquela atmosfera de hora mágica carioca. No centro da vida da imagem, uma mesa de madeira rústica banhada por essa luz, com um prato generoso de frutos do mar frescos — camarões, mariscos, peixe grelhado — mantidos com suas cores reais e apetitosas, vapor sutil sugerindo que acabou de sair da cozinha. Ao lado, uma bebida gelada com gotas de condensação, drink tropical ou chope suado. Ao fundo, desfocado mas presente, o ambiente do quiosque: areia, guarda-sóis, o mar com reflexos do pôr do sol e a sugestão de um palco com músico tocando — a energia da música ao vivo insinuada, não literal. Se couber uma presença humana, que seja natural e espontânea: mãos brindando, alguém sorrindo relaxado, o gesto de quem está aproveitando a experiência — nunca pose artificial. Inspire-se nas fotos reais do estabelecimento para manter a verdade do ambiente e dos pratos, sem copiá-las. A paleta deve nascer da própria cena praiana: os dourados e âmbares do entardecer, os azuis e turquesas do mar, os tons naturais da madeira e da areia, o vermelho-coral dos frutos do mar. Tipografia com personalidade litorânea e sofisticada ao mesmo tempo — um título manuscrito ou com leve toque orgânico que remeta ao artesanal da praia, combinado com um apoio em sans-serif limpo e elegante, mantendo o ar gourmet. Clima geral: aconchegante, vibrante, convidativo, com acabamento de fotografia gastronômica premium. Textos que devem aparecer na arte: o título "A experiência é Dumare" e o apoio "Frutos do mar, pôr do sol e música ao vivo".

CANVAS: 1080×1350 px, proporção 4:5 vertical.
Referências anexadas (4): 4 são fotografias reais do estabelecimento — referência de ambiente, produtos e identidade; preserve suas características essenciais, inspire-se sem copiar.
Textos publicitários: somente os textos exatos indicados na direção — ortografia perfeita em pt-BR.
Peça publicitária final — nunca mockup, interface de app ou template. Fotografias e produtos reais mantêm suas cores.
```

======================================================================
12. Payload sanitizado
Classificação: REGISTRO
======================================================================

```
{
 "body": {
  "model": "openai/gpt-image-2.6-sunburst",
  "prompt": "Peça vertical para o Quiosque Dumare, um gastro-beach bar carioca especializado em frutos do mar, com música ao vivo e clima descontraído de pé na areia. O objetivo é traduzir a experiência completa do lugar: sabor, brisa, música e lifestyle de praia. Construa uma cena de fim de tarde à beira-mar, com a luz dourada e quente do sol baixo entrando na composição, atravessando copos e reflexos nos talheres, criando aquela atmosfera de hora mágica carioca. No centro da vida da imagem, uma mesa de madeira rústica banhada por essa luz, com um prato generoso de frutos do mar frescos — camarões, mariscos, peixe grelhado — mantidos com suas cores reais e apetitosas, vapor sutil sugerindo que acabou de sair da cozinha. Ao lado, uma bebida gelada com gotas de condensação, drink tropical ou chope suado. Ao fundo, desfocado mas presente, o ambiente do quiosque: areia, guarda-sóis, o mar com reflexos do pôr do sol e a sugestão de um palco com músico tocando — a energia da música ao vivo insinuada, não literal. Se couber uma presença humana, que seja natural e espontânea: mãos brindando, alguém sorrindo relaxado, o gesto de quem está aproveitando a experiência — nunca pose artificial. Inspire-se nas fotos reais do estabelecimento para manter a verdade do ambiente e dos pratos, sem copiá-las. A paleta deve nascer da própria cena praiana: os dourados e âmbares do entardecer, os azuis e turquesas do mar, os tons naturais da madeira e da areia, o vermelho-coral dos frutos do mar. Tipografia com personalidade litorânea e sofisticada ao mesmo tempo — um título manuscrito ou com leve toque orgânico que remeta ao artesanal da praia, combinado com um apoio em sans-serif limpo e elegante, mantendo o ar gourmet. Clima geral: aconchegante, vibrante, convidativo, com acabamento de fotografia gastronômica premium. Textos que devem aparecer na arte: o título \"A experiência é Dumare\" e o apoio \"Frutos do mar, pôr do sol e música ao vivo\".\n\nCANVAS: 1080×1350 px, proporção 4:5 vertical.\nReferências anexadas (4): 4 são fotografias reais do estabelecimento — referência de ambiente, produtos e identidade; preserve suas características essenciais, inspire-se sem copiar.\nTextos publicitários: somente os textos exatos indicados na direção — ortografia perfeita em pt-BR.\nPeça publicitária final — nunca mockup, interface de app ou template. Fotografias e produtos reais mantêm suas cores.",
  "quality": "high",
  "aspect_ratio": "4:5",
  "output_format": "png",
  "input_references": [
   {
    "type": "image_url",
    "image_url": {
     "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/5.jpg"
    }
   },
   {
    "type": "image_url",
    "image_url": {
     "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/8.jpg"
    }
   },
   {
    "type": "image_url",
    "image_url": {
     "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/2.jpg"
    }
   },
   {
    "type": "image_url",
    "image_url": {
     "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/1.jpg"
    }
   }
  ]
 },
 "endpoint": "POST https://openrouter.ai/api/v1/images"
}
```

======================================================================
13. Prompt MANUAL aprovado — Benchmark SeekerAI 1
Classificação: REGISTRO
======================================================================

```
Crie uma arte profissional de social media para o Quiosque Dumare, um restaurante de frutos do mar com personalidade gastronômica praiana, descontraída, acolhedora e sofisticada.

Desenvolva uma publicação vertical 4:5 com acabamento de agência profissional, integrando fotografia gastronômica ultrarrealista, direção artística contemporânea e tipografia refinada.

A composição deve transmitir a experiência de desfrutar uma excelente gastronomia à beira-mar, com luz natural, profundidade, texturas autênticas e uma atmosfera tropical convidativa.

Utilize a identidade visual do Brand Kit aprovado:

Tipografia: Cormorant Garamond para títulos e Manrope para textos complementares.

Paleta:
#00AC88 — turquesa institucional.
#00737E — petróleo.
#EFB970 — dourado solar.
#172D43 — azul profundo.
#ECF3F9 — neutro claro.
#1D2227 — grafite.

Integre essas cores naturalmente à direção fotográfica, ao ambiente, aos detalhes gráficos e ao tratamento tipográfico. Não altere artificialmente as cores dos alimentos.

Utilize uma composição rica em profundidade, com gastronomia protagonista, elementos naturais do ambiente praiano e espaço adequado para a mensagem.

Textos da publicação:

"O mar chama.
A mesa responde."

"Sabores que contam a história da casa."

"Uma experiência pensada para ser saboreada sem pressa, do primeiro olhar ao último gole."

"CARDÁPIO · AMBIENTE · EXPERIÊNCIA"

"Conheça a casa"

"DUMARE · GASTRÔ PRAIANA"

Trabalhe a hierarquia tipográfica com contraste de escala, pesos, estilos e cores. Utilize o dourado para destacar informações importantes quando favorecer a composição.

Permita elementos gráficos sutis, gradientes naturais e detalhes de acabamento que contribuam para a identidade da peça.

A direção de arte deverá ser sofisticada, natural e contemporânea, sem aparência de template genérico.

Tenha liberdade para definir composição, iluminação, enquadramento, hierarquia tipográfica e integração dos elementos.

Não invente ofertas, garantias ou logotipos. Caso sejam fornecidas referências reais do estabelecimento, preserve suas características essenciais.

Entregue a arte finalizada, com excelente acabamento publicitário.
CANVAS: 1080×1350 px, proporção 4:5 vertical.
Peça publicitária final — nunca mockup, UI ou template. Ortografia perfeita em pt-BR.

```

======================================================================
14. Configurações efetivas + custos/tempos
Classificação: REGISTRO
======================================================================

```
# Configurações efetivas — Creative Intent Test 01

## Workspace (Dumare, ebcf5760) — preferencias.settings na hora do teste
```json
{
  "social_engine": "intent",
  "social_intent_typo_spec": "0",
  "social_intent_profs": "0",
  "social_intent_eval": "0",
  "social_eval_mode": "nunca",
  "social_max_attempts": "1",
  "social_max_refines": "0",
  "social_modo_teste": "0",
  "social_modelo_ad": "anthropic/claude-opus-4.8",
  "social_img_premium": "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image",
  "social_modelo_review": "google/gemini-3.1-pro-preview",
  "social_reflib": "1", "social_reflib_max": "2",
  "social_typo_specimens": "1",
  "social_quality_target": "9"
}
```

## Execução efetiva (CONFIRMADO pelo run)
| Item | Valor |
|---|---|
| Engine | lab modo `intent` (sem fallback p/ V4) |
| Planner | anthropic/claude-opus-4.8 (intent_modelo gravado) |
| Imagem | openai/gpt-image-2.6-sunburst |
| Qualidade | high |
| Formato | 4:5 — 1232×1536 px |
| Gerações | 1 |
| Avaliação | não executada (eval off) |
| Refinamento | nenhum |
| Espécime tipográfico | não enviado |
| Refs profissionais | nenhuma |
| Refs IG | 4 (ig-5, 8, 2, 1 — idênticas ao benchmark) |
| Custo imagem | US$ 0.0854 (usage.cost do provedor) |
| Custo planner | indisponível (chatText não retorna usage) — est. ~$0.02–0.05 |
| Custo total | ~US$ 0.10–0.14 |
| Tempo imagem | 46.168 ms |
| Tempo planner | não registrado separadamente no lab |

## Brand Kit utilizado
`brand_kits` — workspace ebcf5760 — **versão 24, status "aprovado"**
(kit vigente idêntico ao do benchmark).

```

======================================================================
15. Análise comparativa (manual × automático)
Classificação: HIPÓTESE/análise
======================================================================

# Comparação — Prompt manual (Benchmark aprovado) × Prompt automático (Intent 01)

## A. Prompt manual aprovado — trechos-chave
- "Tipografia: **Cormorant Garamond** para títulos e **Manrope** para textos complementares." — famílias nomeadas DENTRO do prompt ao modelo
- Paleta com **6 HEX explícitos**: #00AC88, #00737E, #EFB970, #172D43, #ECF3F9, #1D2227 — com nomes de papel
- "Utilize o dourado para destacar informações importantes" — instrução de uso da cor
- "Não invente ofertas, garantias ou **logotipos**" — guarda anti-logo
- 6 textos finais escritos entre aspas + hierarquia ("contraste de escala, pesos, estilos e cores")
- "tipografia refinada", "acabamento de agência profissional"
- ~2.300 chars + sufixo técnico

## B. Prompt automático (planner opus-4.8) — trechos-chave
- "Tipografia com personalidade litorânea e sofisticada — **um título manuscrito ou com leve toque orgânico que remeta ao artesanal da praia**, combinado com um apoio em sans-serif limpo" — **NÃO nomeia Cormorant/Manrope**
- "A paleta deve nascer da própria cena praiana: **os dourados e âmbares do entardecer**, os azuis e turquesas do mar... **o vermelho-coral dos frutos do mar**" — paleta reinterpretada como cena; **NENHUM HEX citado**
- "um **gastro-beach bar carioca**" — **erro factual**: Dumare fica na Praia do Julião (Ilhabela), não é carioca
- 2 textos: "A experiência é Dumare" + "Frutos do mar, pôr do sol e música ao vivo" — copy genérica
- ~1.940 chars

## C. O que foi efetivamente enviado ao gerador
- Manual: prompt verbatim + CANVAS + guarda ortografia/mockup
- Automático: image_prompt acima + TECH-BLOCK (canvas, refs, textos, mockup) — **sem linha anti-logo** (logo:false no lab)

## Análise item a item
| Dimensão | Manual | Automático | Efeito |
|---|---|---|---|
| Tipografia | Famílias nomeadas explicitamente | "manuscrito/orgânico" — inventou estilo | Gerador executou brush script (reprovado) |
| Paleta | 6 HEX com papéis | "âmbares/coral" — sem HEX | Laranja saturado dominou |
| Uso da cor | "dourado para destacar" + integrar à cena | "nascer da cena" | Sol alaranjado engoliu a identidade |
| Identidade = obrigação | "identidade visual do Brand Kit aprovado" | tratada como atmosfera inspiracional | Sofisticação perdida |
| Veracidade | "não invente" | inventou "carioca" + logo | Factual errada + logo falsa |
| Copy | 6 textos autorais com hierarquia | 2 textos genéricos | "campanha de bar festivo" |
| Liberdade | "liberdade para definir composição" | idem espírito | Ok |
| Chars/tokens | ~2.300 (~600 tok) | ~1.940 (~500 tok) + tech ~300 | Similar |

## Conclusão da comparação
O manual manda a IDENTIDADE com nomes e códigos ao modelo de imagem; o
automático produziu ATMOSFERA — e a atmosfera (praia/sunset) redefiniu
tipografia e cor. A diferença de qualidade não veio do modelo nem das
refs (idênticas): veio da ausência dos nomes das fontes, dos HEX e das
guardas de veracidade no texto final.


======================================================================
16. Diagnóstico completo
Classificação: HIPÓTESE/análise com itens confirmados
======================================================================

# DIAGNÓSTICO — Por que o planner automático reprovou onde o manual passou

## Veredicto central (CONFIRMADO)

O planner **recebeu** a identidade correta — e **escolheu não usá-la**.

TYPO-DIGEST (enviado, verbatim): "IDENTIDADE TIPOGRÁFICA APROVADA
(obrigatória — não substituir): títulos: Cormorant Garamond... textos:
Manrope... REGRAS: use EXATAMENTE estas famílias".

COLOR-DIGEST (enviado, verbatim): "IDENTIDADE CROMÁTICA APROVADA
(obrigatória — só cores da paleta): primaria #00ac88; secundaria #00737e;
destaque #efb970...".

O image_prompt produzido não cita Cormorant, Manrope, nenhum HEX.
Cita "título manuscrito/orgânico" e "âmbares/coral" — o OPOSTO da regra.

## Origem de cada problema (§4–§6)

### Tipografia manuscrita — origem: PLANNER (confirmado)
- O digest continha as fontes corretas: SIM, verbatim acima.
- O image_prompt menciona as famílias: **NÃO** — recomendou explicitamente
  "título manuscrito ou com leve toque orgânico que remeta ao artesanal".
- Instrução contraditória: parcial — o INTENT_SYSTEM diz "nomeie as
  famílias aprovadas" mas também "intenção, não microgerenciamento";
  o planner resolveu o conflito descartando a regra explícita do user.
- Tech block não alterou tipografia (não contém nada de typo).
- O gerador apenas executou o que foi pedido.

### Laranja saturado — origem: PLANNER (confirmado)
- HEX corretos encaminhados: SIM (digest).
- O planner escolheu: "dourados e âmbares do entardecer" — interpretou
  #efb970 como luz de pôr do sol saturada; a direção "a paleta deve
  nascer da cena" (alinhada ao INTENT_SYSTEM) fez o sol comer a marca.
- Instagram NÃO influenciou — refs são as mesmas do benchmark.

### Logo inventado — origem: lacuna no tech block do lab (confirmado)
`intentTechBlock({logo:false})` omitiu a linha "não desenhe logotipo" —
e o image_prompt não pedia "não invente logo" (o manual pedia). O
gerador desenhou "DUMARE" no porta-guardanapos por iniciativa própria.

### Copy genérica + "carioca" — origem: PLANNER (confirmado)
"A experiência é Dumare / Frutos do mar, pôr do sol e música ao vivo" —
safe e genérica. "gastro-beach bar **carioca**" é fato inventado
(Dumare = Praia do Julião, Ilhabela) — apesar da regra de veracidade
do INTENT_SYSTEM, nada no user prompt dizia a localização (o campo
negocio_verificado com endereço não é passado no caminho do LAB).

## A questão §9 — identidade virou opcional?

**SIM — essa é a falha estrutural confirmada.** O INTENT_SYSTEM lista a
identidade como conhecimento aplicável ("a paleta PODE orientar a cena",
"nomeie as famílias") mas nunca estabelece a hierarquia:

  IDENTIDADE (fontes, cores, marca, fatos) = não-negociável
  EXECUÇÃO (composição, luz, conceito, enquadramento) = liberdade

Ao remover o condicionamento da V4, o system prompt removeu junto a
fronteira entre o que é obrigação e o que é liberdade. O planner,
instruído a comunicar "intenção", tratou nomes de fonte e HEX como
microgerenciamento — e descartou-os.

### Por que o manual funcionou
O prompt manual carrega os nomes/HEX DENTRO do prompt ao modelo de
imagem. No fluxo intent, a identidade existe só no user prompt do
planner — se o planner não a transcreve, ela nunca chega ao gerador.
Há uma falha de arquitetura: a identidade depende de ser ecoada pelo
planner em vez de ser garantida pela montagem do prompt final.

## Hipóteses a verificar (não confirmadas)
1. Se o image_prompt contivesse os nomes/HEX, o sunburst os executaria
   (o benchmark sugere fortemente que sim).
2. Garantir a identidade no TECH-BLOCK (não só no user do planner)
   eliminaria a dependência do eco do planner.
3. Um passo de validação (visible_text + check de "image_prompt cita
   famílias e pelo menos 2 HEX") pegaria a regressão antes de gastar.

## Execução real (§8 — confirmado)
- Engine: lab modo "intent" — NÃO houve fallback pra V4
- Planner: anthropic/claude-opus-4.8 (confirmado, intent_modelo)
- Imagem: openai/gpt-image-2.6-sunburst, quality high, 4:5, 1232×1536
- 1 geração; avaliação OFF; refinamento OFF
- Custos: imagem $0.0854 (registrado) + planner ~$0.02–0.05 (estimado)
- Tempo: 46,2s imagem + ~10–20s planner (estimado)
- Refs: ig-5,8,2,1 — idênticas ao benchmark; sem espécime; sem design-lib

## Classificação
- CONFIRMADO: planner recebeu identidade e a descartou; fonte da
  tipografia/paleta/logo/copy = decisões do planner; refs idênticas;
  ausência da guarda anti-logo no lab; modelo planner = opus-4.8.
- RECONSTRUÍDO: INTENT-USER-PROMPT.txt (montado com os mesmos dados/
  funções do código — o lab não persiste o user prompt; gap real).
- HIPÓTESE: correções propostas na seção acima.
- INDISPONÍVEL: custo exato do planner (chatText não retorna usage).


======================================================================
17. Referências enviadas
Classificação: REGISTRO
======================================================================

# Referências — Teste Intent 01 (15:40:03)

## Enviadas ao gerador (payload.input_references — CONFIRMADO)

| # | Ref | Papel no prompt | Score (ig_cache) | Categorias |
|---|-----|----------------|------------------|------------|
| 1 | ig-5.jpg | foto real — ambiente/produto/identidade | q:0.9 | prato, bebida, ambiente_externo |
| 2 | ig-8.jpg | foto real — ambiente/produto/identidade | q:0.8 | produto, prato, ambiente_externo |
| 3 | ig-2.jpg | foto real — ambiente/produto/identidade | q:0.9 | prato, produto |
| 4 | ig-1.jpg | foto real — ambiente/produto/identidade | q:0.8 | serviço, pessoa, ambiente_externo |

**Idênticas ao Benchmark SeekerAI 1** — mesmo conjunto (ig-5, 8, 2, 1) e mesma ordem. A seleção por score + categorias funcionou exatamente como no benchmark.

## Ausentes (por configuração — CONFIRMADO)
- Espécime tipográfico: OFF (`social_intent_typo_spec=0`)
- Referências profissionais (design-lib): OFF (`social_intent_profs=0`)
- Refs manuais do usuário: nenhuma enviada no teste

## Permissões
Refs IG entram como `input_references` de composição (permitidas para
influência, não para cópia — o tech block instrui "preserve características
essenciais, inspire-se sem copiar").

## Logo na arte final (CONFIRMADO)
O porta-guardanapos com "DUMARE" na imagem final é **invenção do gerador**:
no lab o tech block foi montado com `logo:false` → a linha "não desenhe
logotipo" NÃO foi incluída (ver TECH-BLOCK.txt — a linha está ausente).
O manual do benchmark também não tinha essa guarda, mas pedia
"não invente... logotipos" no corpo do prompt — o automático não pediu.
