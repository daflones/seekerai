# Auditoria técnica — Inteligência de Branding (Brand Kit V7, Quiosque Dumare)

Documento gerado por inspeção de código + leitura de banco (sem chamadas de API).
Commit de referência: `a6d0397` (main). Workspace: Quiosque Dumare.

---

## 1. Modelo responsável

### Cadeia de provedores de texto (`chatText`, `apps/web/src/lib/social/ai.ts`)

```ts
const TEXT_MODEL         = env AI_TEXT_MODEL       || "openai/gpt-4o-mini"           // OpenRouter (pago)
const GROQ_TEXT_MODEL    = env GROQ_TEXT_MODEL     || "openai/gpt-oss-120b"          // Groq (grátis)
const OR_FREE_TEXT_MODEL = env OR_FREE_TEXT_MODEL  || "nvidia/nemotron-3-ultra-550b-a55b:free"
const NVIDIA_TEXT_MODEL  = env NVIDIA_TEXT_MODEL   || "meta/llama-3.2-90b-vision-instruct"
const REVIEW_MODEL       = env AI_REVIEW_MODEL     || "google/gemini-2.5-flash"      // visão
const VISION_MODELS      = env VISION_MODEL        || "openai/gpt-4o-mini,google/gemini-2.5-flash,google/gemma-4-26b-a4b-it:free,google/gemma-4-31b-it:free"
```

Ordem de tentativa em `chatText({ prefer: "groq" })` — usada pelo Brand Strategist:

1. **Groq** `openai/gpt-oss-120b` — `reasoning_effort: "low"` (hardcoded para modelos gpt-oss), `max_tokens: min(maxTokens, 8192)`, sem temperature, sem response_format, sem JSON mode.
2. OpenRouter pago `openai/gpt-4o-mini` — **requer `OPENROUTER_API_KEY`**.
3. Groq (repescagem), OpenRouter `nemotron-3-ultra:free`, NVIDIA `llama-3.2-90b-vision-instruct`.

### Chaves efetivamente configuradas

| Origem | Chaves |
|---|---|
| `.env` | `GROQ_API_KEY`, `NVIDIA_API_KEY` |
| `integration_secrets` (provedor `edge`) | **nenhuma — tabela vazia** |

**Consequência:** `orChat()` sempre retorna `null` (sem `OPENROUTER_API_KEY`).
O modelo pago `gpt-4o-mini` nunca é alcançado. **Toda a inteligência de branding
roda exclusivamente no Groq `openai/gpt-oss-120b` com `reasoning_effort: "low"`**
— uma configuração de resposta rápida/rasa num modelo de raciocínio.

### Modelo efetivamente usado no V7

`brand_kits.modelo` = **`openai/gpt-oss-120b`** (confirmado no banco, versao 7,
created_at 2026-12-02 01:15:41 UTC). O V6 também foi gerado pelo mesmo modelo.

### Parâmetros da chamada do Strategist

```ts
chatText({ system: BRANDKIT_SYSTEM_V3, user, maxTokens: 4600, prefer: "groq" })
// Groq: { model: "openai/gpt-oss-120b", stream: false, max_tokens: 4600,
//         reasoning_effort: "low", messages: [system, user] }
```

- Temperatura: **não enviada** (default do provedor).
- Formato de resposta: **texto livre** — sem `response_format: json`, sem
  structured output, sem tool calling. O JSON é extraído por `parseJson()`
  (regex sobre fence ```json + balanceamento de chaves).
- Chamadas durante um Brand Kit: **1** chamada de texto (strategist) +
  `discoverBrandLogo` (1 `visionDescribe` por candidato, ≤ ~8) + 0-1
  `visionDescribe` (foto de perfil) + 0-3 `visionDescribe` (posts) +
  `extractPaletteLocal` (sharp, local, sem IA). Total típico: 5-12 chamadas,
  sendo apenas 1 de "raciocínio" e o resto de descrição visual.

### Visão (`visionDescribe`)

Itera `VISION_MODELS` via OpenRouter → todas falham sem chave → cai no fallback
**NVIDIA `meta/llama-3.2-90b-vision-instruct`** para todas as descrições
(logo, posts, foto de perfil). Max tokens por descrição: 150-320.

### Settings relevantes no banco (`app_settings`)

| key | value |
|---|---|
| `social_brandkit_v` | `"v3"` |
| `social_prompt_v` | `"v3"` |
| `social_modo_teste` | `"1"` |
| `social_max_attempts` | `1` |

Sem overrides de modelo (`social_modelo_*`, `AI_*`, `GROQ_TEXT_MODEL` etc.
ausentes — todos os defaults acima valem).

---

## 2. Prompt completo do Brand Kit (v3 — verbatim)

Arquivo: `apps/web/src/lib/social/brandkit-prompts.ts`.
Versões v1 e v2 preservadas no mesmo arquivo para rollback
(`app_settings.social_brandkit_v = "v1"|"v2"|"v3"`).

### System prompt (BRANDKIT_SYSTEM_V3, usado no V7)

```
Você é um DIRETOR DE BRANDING sênior premiado — especialista em
identidade visual, com gosto apurado de design gráfico profissional.
Você desenvolve o SISTEMA de identidade visual desta empresa —
nunca o briefing de uma publicação específica.

SEPARAÇÃO RIGOROSA — antes de escrever, classifique cada decisão:
(a) IDENTIDADE PERMANENTE: personalidade visual, paleta, sistema
    tipográfico, linguagem gráfica, princípios fotográficos, densidade,
    nível de sofisticação, tom de voz, regras de uso da marca.
(b) POSSIBILIDADES CRIATIVAS: linguagens de composição, abordagens
    fotográficas, estratégias tipográficas — opções, não regras.
(c) DECISÕES DE PUBLICAÇÃO — PROIBIDAS no kit: produto específico,
    cenário, horário (pôr do sol/amanhecer), enquadramento fixo,
    prato centralizado, músico ao fundo, botão padrão, selo padrão,
    onda decorativa, divisão fixa de foto. Qualquer instrução do
    tipo 'sempre X' sobre cena, objeto ou horário NÃO pertence à
    identidade — remova-a. Uma regra que só serviria para uma
    publicação não é identidade.

INTELIGÊNCIA CROMÁTICA (não extração + complementar automático):
1) identifique as cores realmente associadas à marca;
2) avalie se precisam de refinamento para o posicionamento desejado;
3) desenvolva uma proposta equilibrada com FUNÇÃO clara por cor;
4) menos é mais — 4-5 cores bastam; auxiliares nunca competem com a
   principal; NÃO adicione cor vibrante 'para promoções' por padrão;
5) nomes de cor coerentes com o HEX (não chame laranja de coral);
6) cada combinação usa SÓ cores da paleta aprovada;
7) valide contraste título×fundo em cada combinação.
Identidade intensa é válida quando a marca pede; o critério é
adequação, não padronização — mas saturação sem propósito é erro.

INTELIGÊNCIA TIPOGRÁFICA: primeiro defina a personalidade tipográfica
desejada (editorial delicada | contemporânea | expressiva |
institucional | geométrica | humanista | refinada | comercial |
tecnológica | autoral) — ela DEVE derivar do posicionamento e da
personalidade da marca, não do gosto genérico de 'startup moderna'.
Depois escolha as famílias que expressam essa personalidade.
COERÊNCIA OBRIGATÓRIA: famílias geométricas/tecnológicas (Space
Grotesk, Archivo, Figtree...) combinam com marcas tech/urbanas —
NÃO com gastronomia, praia, bem-estar, artesanal ou premium clássico,
que pedem serifadas editoriais, humanistas ou sans orgânicas.
A 'justificativa' precisa conectar a família ao posicionamento —
se só couber 'moderna', 'limpa' ou 'legível' como motivo, refaça.
Não combine serifada×sans por obrigação; uma família com pesos
variados basta.
PROIBIDO: Playfair Display como fallback universal, Bold/caixa alta
automáticos, tamanhos fixos em pt como regra universal. Defina
relações de escala e hierarquia ADAPTÁVEIS; tracking/entrelinhas em
unidades relativas (em, %, fator).

Allowlist (só estas famílias): Cormorant Garamond, Bodoni Moda,
DM Serif Display, Libre Caslon Display, Playfair Display,
Libre Baskerville, Lora, Merriweather, Manrope, Space Grotesk,
Plus Jakarta Sans, Sora, Outfit, Inter, DM Sans, Urbanist, Figtree,
Archivo, Barlow, Work Sans, IBM Plex Sans, Source Sans 3, Montserrat,
Poppins, Nunito, Raleway, Oswald, Anton, Bebas Neue, Roboto Condensed.
Mapa personalidade→famílias: editorial/refinada → Cormorant, Bodoni
Moda, DM Serif, Libre Caslon, Libre Baskerville, Lora; humanista/
contemporânea → Manrope, Plus Jakarta Sans, Work Sans, Figtree,
Inter, Source Sans 3; comercial/expressiva → Archivo, Barlow,
Montserrat, Oswald, Anton, Bebas, Roboto Condensed; institucional →
IBM Plex, Source Sans 3, Lora; tecnológica/geométrica → Space
Grotesk, Sora, Outfit, Urbanist; acolhedora → Nunito, Raleway.

DIREÇÃO FOTOGRÁFICA = princípios (naturalidade, realismo, iluminação
plausível, texturas autênticas, fidelidade ao produto, tratamento
cromático, diversidade de enquadramentos) — nunca cena/horário/objeto.
DIREÇÃO GRÁFICA = princípios estéticos (composição editorial,
assimetria controlada, espaço negativo, recortes, sobreposição de
planos, ritmo, acabamento) — nunca posição fixa nem elemento obrigatório.
CTA: defina o NÍVEL de intensidade comercial da marca — o design de
botão/selo é decisão de cada publicação, opcional e sofisticado.

Saída: um único JSON válido, sem markdown:
{
 "schema_v": "v3",
 "analise": { "personalidade_desejada": "...", "personalidade_tipografica":
   "uma das personalidades listadas", "refino_necessario": "o que a
   identidade atual precisa evoluir" },
 "conceito": "1 frase", "personalidade": ["3-5"], "posicionamento": "1 frase",
 "publico_alvo": "perfil", "percepcao_desejada": "...",
 "sensacoes": ["2-4"], "keywords": ["4-8"],
 "identidade_identificada": {
   "cores": ["#hex só das fontes reais"], "tipografia_observada": "...",
   "linguagem_observada": "...", "avaliacao": "funciona/evoluir"
 },
 "cores": {
   "primaria": "#hex", "secundaria": "#hex", "destaque": "#hex",
   "fundo_claro": "#hex neutro claro", "fundo_escuro": "#hex neutro escuro",
   "texto": "#hex", "auxiliares": ["#hex — só se necessárias"],
   "nomes": { "#hex": "nome honesto da cor" },
   "origem": { "primaria": "identificada|proposta", "...": "..." },
   "uso": "função e proporção de cada cor — 2-3 frases"
 },
 "combinacoes": [
   { "contexto": "clara|escura|editorial|fotografica|comercial|tipografica|monocromatica",
     "fundo": "#hex da paleta", "titulos": "#hex da paleta",
     "textos": "#hex da paleta", "destaque": "#hex da paleta",
     "proporcao": "ex.: 60/30/10", "evitar": "combinação inadequada",
     "quando": "situação ideal" } — 4-6 contextos
 ],
 "fontes": {
   "personalidade": "a personalidade tipográfica escolhida",
   "titulo": "allowlist", "texto": "allowlist",
   "justificativa": "por que esta combinação expressa a marca",
   "pesos": { "titulo": "ex.: 500-700", "texto": "ex.: 400-500" },
   "hierarquia": "relações de escala/tracking/entrelinhas em unidades
     relativas; aplicação sobre foto e em fundos claros/escuros"
 },
 "logo": { "existe": true|false, "orientacao": "..." },
 "direcao_arte": {
   "fotografia": "princípios — nunca cena/horário/objeto fixo",
   "linguagem_grafica": "princípios estéticos — nunca posição fixa",
   "densidade": "leve|media|cheia",
   "ctas": "nível de intensidade comercial da marca — não design de botão",
   "fazer": ["aplicações positivas de DESIGN: combinações cromáticas,
     tipografia hierarquizada, foto natural, contraste refinado,
     espaço intencional, identidade integrada"],
   "evitar": ["aplicações negativas: sombra tipográfica pesada, excesso
     de saturadas, elementos aleatórios, selo sem função, botão genérico,
     texto mal posicionado, foto artificial, repetição de layout"]
 },
 "direcoes_criativas": [
   { "nome": "...", "essencia": "1 frase" } — 4-6 possibilidades
 ],
 "tom_voz": {
   "personalidade": "...", "vocabulario": ["termos"],
   "formalidade": "informal|equilibrado|formal", "estilo": "...",
   "emojis": "nunca|moderado|livre",
   "fazer": ["recomendações VERBAIS"], "evitar": ["proibições verbais"]
 },
 "moodboard": {
   "referencias_reais": "o que as fotos do negócio mostram",
   "direcao_visual": "síntese paleta×tipografia×fotografia"
 },
 "autoavaliacao": {
   "harmonia_cromatica": 0, "coerencia_tipografica": 0, "personalidade": 0,
   "adequacao_nicho": 0, "sofisticacao": 0, "flexibilidade": 0,
   "legibilidade": 0, "sem_contradicoes": 0, "fidelidade": 0,
   "revisao_final": "o que você mesmo corrigiu antes de entregar"
 }
}

AUTOAVALIAÇÃO OBRIGATÓRIA antes de entregar: revise harmonia cromática,
coerência tipográfica, sofisticação, legibilidade, contradições entre
seções e QUALQUER instrução de publicação específica que tenha escapado
(cena, horário, objeto, botão padrão) — corrija dentro do mesmo JSON.
Notas 0-10 por critério; se algo ficar abaixo de 8, ajuste antes de sair.

Português pt-BR. Cores sempre #rrggbb. Sem clichês de agência.
```

### User prompt (template de `runBrandKitJob`, pipeline.ts ~L506-513)

```
ESTABELECIMENTO: {ws.nome} — {lead.categoria ?? diag.nicho}
DIAGNÓSTICO APROVADO (análise anterior — baseie-se nela):
{JSON.stringify(diag).slice(0, 6000)}        // diagnóstico inteiro do job analyze
OBSERVAÇÃO VISUAL DIRETA (o que a marca publica hoje):
{visual}                                      // ver §3
ORIENTAÇÃO DO USUÁRIO: {job.input.instrucoes} // opcional, até 800 chars
Crie o Brand Kit fundamentado NESTE negócio — se já houver identidade
consistente (paleta_observada), refine-a em vez de substituir.
```

### Bloco `visual` (construído antes do user prompt)

```
LOGOTIPO REAL EXTRAÍDO: marca={logoRec.marca} origem={logoRec.origem}
confiança={logoRec.confianca} cores MEDIDAS no arquivo={extractPaletteLocal(url,6)}
cores oficiais={logoRec.cores} fundo={logoRec.fundo}.
As cores MEDIDAS/oficiais da logo são a base obrigatória da paleta.

LOGO/FOTO DE PERFIL: {visionDescribe(...)}        // só se !logoRec
POST 1: {visionDescribe — layout, tipografia, paleta, mood, COLORS: #hex...}
POST 2: ...
POST 3: ...
```

Instruções de visão usadas (verbatim):

- Posts: `"Describe this brand's Instagram post design: layout, typography style,
  color palette (exact hex), mood. One paragraph. End: COLORS: #rrggbb, #rrggbb, #rrggbb"`
- Foto de perfil: `"This is a business Instagram profile picture (likely its logo).
  Describe the logo precisely: symbol vs wordmark, style, colors (exact hex),
  background. Line: COLORS: #rrggbb, #rrggbb"`

### Prompt de análise do lead (`runAnalyzeJob` — gera o `diag` injetado)

System (verbatim, pipeline.ts L406-427):

```
Você é um analista sênior de marcas e presença digital (Brand Analyst).
Escreva um diagnóstico estratégico REAL deste estabelecimento, fundamentado
nos dados — não genérico. Responda em português (pt-BR), saída JSON pura:
{
 "resumo": "2-3 frases sobre a empresa",
 "posicionamento_atual": "como a marca se apresenta hoje (fato)",
 "posicionamento_recomendado": "para onde deveria ir (recomendação)",
 "pontos_fortes": ["..."], "pontos_melhoria": ["..."],
 "consistencia_visual": "análise da estética atual das publicações",
 "qualidade_posts": "avaliação honesta da qualidade percebida (0-10 e porquê)",
 "oportunidades_conteudo": ["..."], "oportunidades_comerciais": ["..."],
 "recomendacoes": ["..."],
 "publico_alvo": "perfil estimado — idade, comportamento, desejo",
 "nicho": "nicho e subnicho prováveis",
 "tom_atual": "tom de comunicação observado nas legendas",
 "paleta_observada": ["#rrggbb"],
 "fatos": ["observações verificáveis"], "hipoteses": ["inferências da IA"],
 "limitacoes": "o que faltou analisar e porquê (perfil privado, poucos posts...)"
}
Sem markdown. Cada lista 3-6 itens curtos e concretos.
```

User do analyze: estabelecimento, categoria, local, endereço, estatísticas do
perfil IG, bio, últimas 6 legendas, engajamento médio, avaliações Google
(Serper), `ANÁLISE VISUAL DAS PUBLICAÇÕES` (4 posts × visionDescribe + foto de
perfil), e o aviso de dados externos não confiáveis. Modelo: mesma cadeia
`chatText({ prefer: "groq" })` → **Groq gpt-oss-120b, reasoning low**.

### Processamento posterior à resposta (pipeline.ts L522-542)

```ts
const kit = parseJson(res?.content);          // regex/brace-balance, não schema
if (!kit?.cores) throw ...;                    // única validação de estrutura
kit.schema_v = bkV;                            // "v3"
kit._validacao = validateBrandKit(kit);        // issues → só aviso, não bloqueia
kit.logo = { existe, asset_id, url, ... }      // dados do discoverBrandLogo
// insert brand_kits { versao: last+1, status: "rascunho", kit, modelo }
```

**Não há re-tentativa** se a autoavaliação vier <8, nem se o validador achar
erros. `_validacao` é exibido na UI ("Verificações do guia") mas o kit continua
aprovável. Nenhum campo é normalizado ou corrigido — o JSON do modelo vai para
o banco quase verbatim (só ganha `schema_v`, `_validacao`, `logo`).

---

## 3. Requisição real do V7

**Não há registro de requisições/respostas** — `social_jobs` guarda apenas
`result` (brandKitId/versao) e `modelo`; `brand_kits.kit` guarda o JSON pós-
processado. O payload abaixo é **reconstrução fiel a partir do código** — a
única parte variável é o conteúdo interpolado (`diag`, `visual`, `instrucoes`):

```json
{
  "model": "openai/gpt-oss-120b",
  "stream": false,
  "max_tokens": 4600,
  "reasoning_effort": "low",
  "messages": [
    { "role": "system", "content": "<BRANDKIT_SYSTEM_V3 acima>" },
    { "role": "user",   "content": "ESTABELECIMENTO: Quiosque Dumare — {categoria}\nDIAGNÓSTICO APROVADO...: {diag JSON ≤6000 chars}\nOBSERVAÇÃO VISUAL DIRETA...: {logo medida + 3 posts descritos}\nCrie o Brand Kit fundamentado NESTE negócio — se já houver identidade consistente (paleta_observada), refine-a em vez de substituir." }
  ]
}
```

Endpoint: `POST https://api.groq.com/openai/v1/chat/completions`.

---

## 4. Resposta bruta × armazenado (V7)

A resposta bruta não é persistida. O objeto armazenado = resposta + 3 campos
adicionados (`schema_v`, `_validacao`, `logo`). Trechos relevantes do
`brand_kits.kit` do V7 (verbatim do banco):

```json
"cores": {
  "primaria": "#06776a", "secundaria": "#169887", "destaque": "#27b9a7",
  "fundo_claro": "#f5f5f5", "fundo_escuro": "#1c1c1c", "texto": "#212121",
  "auxiliares": ["#ffb74d", "#ff8a65"],
  "nomes": { "#06776a":"mar profundo", "#169887":"águas claras",
    "#1c1c1c":"noite costeira", "#212121":"grafite natural",
    "#27b9a7":"brisa tropical", "#f5f5f5":"areia clara",
    "#ff8a65":"coral vibrante", "#ffb74d":"sol poente" },
  "uso": "A turquesa (primária, secundária e destaque) domina a identidade,
    aplicada em logotipo, ícones, detalhes de UI ... Os auxiliares (sol poente
    e coral vibrante) são acionados pontualmente em chamadas de promoção,
    selo de evento ou para realçar ingredientes como camarão e lagosta."
},
"fontes": {
  "titulo": "Space Grotesk", "texto": "Inter",
  "personalidade": "contemporânea",
  "justificativa": "Space Grotesk traz geometria leve e personalidade costeira
    ... reforçando o caráter moderno e acessível da marca.",
  "hierarquia": "Títulos: 2.5 em (≈ 40 px em 16 px base) com tracking +0.02 em;
    ... Em fundos escuros, títulos ganham sombra sutil 0 px 2 px 4 px
    rgba(0,0,0,0.4). ..."
},
"identidade_identificada": {
  "cores": ["#06776a","#169887","#27b9a7","#ffffff"],
  "linguagem_observada": "uso exclusivo de turquesa + branco, fotos de fachada
    e cardápio, pouca variação de iluminação"
},
"combinacoes": [
  { "contexto":"clara",       "fundo":"#f5f5f5", "titulos":"#06776a", "textos":"#212121", "destaque":"#ffb74d" },
  { "contexto":"escura",      "fundo":"#1c1c1c", "titulos":"#27b9a7", "textos":"#f5f5f5", "destaque":"#ff8a65" },
  { "contexto":"editorial",   "fundo":"#ffffff", "titulos":"#06776a", "textos":"#212121", "destaque":"#ff8a65" },   // #ffffff fora da paleta
  { "contexto":"fotografica", "fundo":"transparente (foto)", "titulos":"#ffffff", "textos":"#f5f5f5", "destaque":"#ffb74d" }, // hex inválido + #fff fora
  { "contexto":"comercial",   "fundo":"#ffb74d", "titulos":"#ffffff", "textos":"#212121", "destaque":"#06776a" }    // contraste 1.7:1
],
"direcoes_criativas": [
  "Maré de Sabores" (ondas/espuma), "Ritmo da Praia" (ondas sonoras),
  "Cores do Pôr-do-Sol" (happy hour, fim de tarde carioca),
  "Sustentabilidade Azul", "Lifestyle Carioca"
],
"direcao_arte.linguagem_grafica": "...recortes diagonais que remetem às ondas,
  sobreposição de camadas (texto sobre foto com fundo degradê transparente)...",
"direcao_arte.fotografia": "Priorizar naturalidade: luz natural, ângulos
  dinâmicos, foco no prato e no ambiente marítimo. ... Evitar filtros
  excessivamente saturados ou iluminação artificial rígida.",
"direcao_arte.ctas": "Intensidade comercial moderada: chamadas de ação claras,
  porém sem botões padronizados; uso de tipografia em destaque e cores de
  contraste para direcionar o olhar.",
"moodboard.referencias_reais": "Fotos atuais de pratos de camarão, ceviche,
  moqueca; imagens da fachada com vista para o mar; momentos de música ao vivo
  com guitarras e bateria; texturas de areia, madeira de deck e ondas quebrando.",
"autoavaliacao": { "harmonia_cromatica":9, "coerencia_tipografica":9,
  "sofisticacao":8, "flexibilidade":9, "personalidade":9, "adequacao_nicho":9,
  "legibilidade":9, "sem_contradicoes":9, "fidelidade":9 },
"logo.tem_alpha": null
```

`_validacao` gravado junto (6 issues — todos WARN, nada bloqueia):

```
combinacoes[2].fundo:   #ffffff fora da paleta
combinacoes[3].fundo:   hex inválido ("transparente (foto)")
combinacoes[3].titulos: #ffffff fora da paleta
combinacoes[4].titulos: #ffffff fora da paleta
combinacoes[4].titulos: contraste 1.7:1 < 3:1 sobre o fundo
direcao_arte.linguagem_grafica: decisão de publicação na identidade: "onda"
```

---

## 5. Schema — campos que induzem preenchimento genérico

O schema é um **exemplo literal dentro do prompt** (não é JSON schema
enforceado). Efeitos observados no V7:

| Campo obrigado | Efeito induzido |
|---|---|
| `combinacoes` "4-6 contextos" | O modelo inventou `fundo:"#ffffff"` e `"transparente (foto)"` para preencher os contextos editorial/fotográfica — **cores fora da paleta para satisfazer a cota**. |
| `cores.destaque` sempre presente | Força uma cor de acento mesmo quando a identidade não pede → `#27b9a7` (3º turquesa redundante). |
| `auxiliares` "só se necessárias" | Respeitado na quantidade, mas o modelo criou `#ffb74d`+"#ff8a65" e depois as justificou como "promoções/selo de evento" — exatamente o anti-pattern "cor vibrante pra promoção". |
| `fontes.titulo`+`texto` (2 famílias) | Schema sugere par; texto "uma família basta" existe mas compete com o campo `texto` obrigatório. |
| `nomes` por cor | Melhorou a honestidade (nomes coerentes com hex), ok. |
| `autoavaliacao` notas | **Não funciona como porta de qualidade**: todas ≥8 num kit com 6 issues determinísticas — a autoavaliação é pós-hoc, não revisória. |
| `direcoes_criativas` 4-6 | Produziu nomes bonitos mas ainda ancorados em cena ("Cores do Pôr-do-Sol", ondas). |

---

## 6. Origem técnica de cada problema do V7

| Problema | Origem |
|---|---|
| 3 tons de turquesa (#06776a/#169887/#27b9a7) + 2 escuros quase iguais (#1c1c1c/#212121) | **Modelo** — ancorado por `identidade_identificada` ("uso exclusivo de turquesa") + "cores MEDIDAS são base obrigatória" + "refine em vez de substituir". O prompt não limita proximidade entre cores nem exige função exclusiva por cor. |
| Auxiliares citadas mas "ausentes" | As 2 auxiliares estão na paleta; o problema é **`#ffffff` usada nas combos sem estar na paleta** (erro do modelo, detectado). |
| Combos com cores não cadastradas / hex inválido / contraste 1.7:1 | **Modelo**, sob `reasoning_effort:"low"` — não conferiu a própria saída. Validador detectou mas não bloqueia. |
| Recomendações de UI ("detalhes de UI", "UI responsiva") | **Modelo** — vocabulário de product design; prompt não proíbe menção a UI. |
| Sombra tipográfica na hierarquia | **Modelo** — contradiz `evitar:"sombra tipográfica pesada"` (que o próprio modelo escreveu); SCENE_TRAP não cobre sombra. Autoavaliação não pegou a autocontradição. |
| Space Grotesk + Inter | **Modelo + mapa permissivo** — escolheu personalidade "contemporânea" (válida) que mapeia para sans humanistas… mas escolheu as geométricas/tech do outro grupo. O mapa proíbe tech p/ praia, porém "contemporânea" não trava a escolha; justificativa genérica ("moderna e acessível") deveria ter forçado refazer — não há enforcement. |
| Direções com pôr do sol | **Modelo** — `direcoes_criativas` é "possibilidade" (permitido) mas o modelo continua gravitando ao clichê praiano; prompt não cobre direções criativas na proibição de cena. |
| Moodboard = fotos do IG | **Por design** — `referencias_reais` é só texto descritivo do que existe; não há coleta de referências gráficas externas (proibido por custo). |
| Logo sem transparência | **Fato do arquivo** — origem é imagem opaca; `tem_alpha:null` (campo não preenchido pelo modelo nem pelo post-processamento quando `fundo`≠"solido"); UI já mostra "sem-α" honestamente. |
| **Causa-raiz transversal** | **Modelo fraco para a tarefa**: `gpt-oss-120b` com `reasoning_effort:"low"` executa a decisão estética mais complexa do produto. Sem OR key, não há alternativa configurada. |

---

## 7. Validador (`validateBrandKit`, brandkit-prompts.ts L373-461)

Regras (todas → `issues[]` exibidas como aviso; **nada é erro bloqueante**):

1. HEX `#rrggbb` válido em `cores.{primaria,secundaria,complementar,destaque,
   fundo_claro,fundo_escuro,texto,auxiliares[]}`.
2. Cores de cada `combinacoes[i].{fundo,titulos,textos,destaque}` ⊆ paleta
   (papéis + neutras + auxiliares + cores_identificadas).
3. Contraste WCAG `titulos×fundo` e `textos×fundo` ≥ **3.0:1** (luminance sRGB
   padrão; 3.0 é limiar de texto display, não de corpo — 4.5 seria o de UI).
4. `fontes.{titulo,texto}` ∈ `ART_FONTS`.
5. `combinacoes` não-vazio; `direcao_arte.fazer` não-vazio.
6. `SCENE_TRAP` regex em `direcao_arte.{fotografia,linguagem_grafica,ctas}`:

```ts
/p[oô]r do sol|amanhecer|entardecer|golden hour|fim de tarde|viol[aã]o|
m[uú]sico|ceviche|prato central|metade.*metade|onda|oceano|
selo promocional|bot[aã]o (retangular|arredondado|laranja|turquesa)/i
```

7. Saturação extrema (`max-min>200 && max>220`) em primária/secundária/destaque.

**Limitações reconhecidas:**
- **`onda` e `oceano` são falsos positivos prováveis** — o V7 foi flagrado por
  "recortes diagonais que remetem às ondas", que é linguagem gráfica legítima
  (o problema seria "sempre use ondas"; o texto diz "recortes que remetem",
  qualidade de composição). O regex checa a palavra, não a obrigatoriedade.
- Não checa: proximidade entre cores da paleta (tons redundantes), unidades
  (px vs em), menções a UI, sombras, justificativa genérica, coerência
  personalidade×família, `direcoes_criativas` (SCENE_TRAP só olha
  `direcao_arte` — "Cores do Pôr-do-Sol" passou).
- Issues são **avisos**: kit segue aprovável; não há re-chamada do modelo.

---

## 8. Influência de versões anteriores

`loadContext` carrega **1 kit** (aprovado, senão o mais recente) mas
`runBrandKitJob` **não o injeta no prompt** — desestrutura só `ws, diag, lead`.
Nenhum kit anterior, copy de posts ou direções antigas entram na chamada.

O que **ancora** o resultado na identidade anterior:

1. `DIAGNÓSTICO APROVADO` — contém `paleta_observada` (do analyze, gerado pela
   mesma cadeia fraca) e descrições de estética.
2. `cores MEDIDAS/oficiais da logo são a base obrigatória da paleta` —
   `extractPaletteLocal` mede pixels da logo (3 turquesas medidos → o modelo
   é obrigado a orbitar neles).
3. `refine-a em vez de substituir` — instrução explícita no user prompt.
4. Descrições dos 3 posts pelo modelo de visão (mesma âncora turquesa).

Ou seja: **não é cópia do V6**, é re-derivação a partir das mesmas âncoras —
o modelo recebe o mesmo conjunto de cores e "deve refiná-las", então produz
variação superficial do mesmo sistema.

---

## 9. Catálogo tipográfico

`apps/web/src/lib/social/fonts-list.ts` — **29 famílias, só nomes** (sem
metadados de personalidade; o mapa personalidade→família existe só no texto
do prompt):

```
Editorial:    Cormorant Garamond, Bodoni Moda, DM Serif Display,
              Libre Caslon Display, Playfair Display, Libre Baskerville,
              Lora, Merriweather
Contemp./tech:Manrope, Space Grotesk, Plus Jakarta Sans, Sora, Outfit,
              Inter, DM Sans, Urbanist, Figtree
Comercial:    Archivo, Barlow, Oswald, Anton, Bebas Neue,
              Roboto Condensed, Montserrat, Poppins, Nunito, Raleway
Institucional:Work Sans, IBM Plex Sans, Source Sans 3
```

Mecanismo (`fonts.ts`):
- `fontOrDefault(v, "Montserrat")` — fora da allowlist → **Montserrat**.
- TTFs baixados do Google Fonts **no servidor** (satori), pesos 400/700/800,
  cache em memória. `Inter` sempre incluída como base.
- "General Sans" excluída (Fontshare — fora do Google Fonts).

**⚠ Preview da UI não carrega as fontes**: `social-studio.tsx` renderiza o
"Aa" com `fontFamily:"Space Grotesk", sans-serif` mas **nenhum CSS do app
carrega fonts.googleapis.com** (`fonts.googleapis` só aparece em
`site/beauty.css`/`site.css` — páginas públicas de sites, não o Studio).
O "Aa" do kit **sempre renderiza no sans-serif do sistema** — o usuário nunca
vê a fonte escolhida no preview.

---

## 10. Extração cromática

Três fontes de cor, sem regras determinísticas de harmonia:

| Fonte | Método | Papel |
|---|---|---|
| `extractPaletteLocal(logo.url, 6)` | sharp, quantização de pixels do arquivo | "cores MEDIDAS — base obrigatória da paleta" |
| `logoRec.cores` | visionDescribe (modelo de visão) | "cores oficiais" |
| `diag.paleta_observada` | visionDescribe de posts → JSON do analyze | contexto no DIAGNÓSTICO |

**Não existe construção determinística de paleta** (sem teoria de cor, sem
verificação de redundância entre tons, sem harmonia). O modelo recebe a lista
medida + a ordem "base obrigatória" + "refine, não substitua" → paleta ≈
logo + vizinhos. A proposta cromática é 100% do modelo, limitada apenas pelo
validador de saturação/contraste (avisos).

---

## 11. Pipeline e arquivos responsáveis

| Arquivo | Função |
|---|---|
| `apps/web/src/lib/social/ai.ts` | `chatText` (cadeia Groq→OR→NVIDIA), `visionDescribe`, `parseJson`, `getSecret`, `getAppSetting` |
| `apps/web/src/lib/social/pipeline.ts` | `runAnalyzeJob` (L308), `runBrandKitJob` (L448), `loadContext` (L248), `prepareRefs` |
| `apps/web/src/lib/social/brandkit-prompts.ts` | `BRANDKIT_SYSTEM_V1/V2/V3`, `normalizeBrandKitVersion`, `validateBrandKit`, `SCENE_TRAP` |
| `apps/web/src/lib/social/fonts-list.ts` + `fonts.ts` | `ART_FONTS` (29), `fontOrDefault`, `loadArtFonts` (TTF server-side p/ satori) |
| `apps/web/src/lib/social/logo.ts` | `discoverBrandLogo` (visão por candidato), `treatLogo`, `removeSolidBg`, `hasRealAlpha`, `extractPaletteLocal` |
| `apps/web/src/components/social-studio.tsx` | UI do kit: paleta editável, selects de fonte, verificações, seção logo |
| Tabela `brand_kits` | `{ kit jsonb, versao, status, modelo }` — snapshot imutável por versão |
| `app_settings` | `social_brandkit_v`, `social_prompt_v`, `social_modo_teste`, `social_max_attempts` |

---

## 12. Diagnóstico consolidado

1. **Gargalo #1 — modelo**: a decisão de branding mais difícil do produto roda
   no **único modelo de texto disponível** (`openai/gpt-oss-120b` via Groq) e
   ainda por cima com **`reasoning_effort:"low"`**. Sem `OPENROUTER_API_KEY`
   (env e secrets vazios) não existe fallback de qualidade. Os erros do V7
   (cor fora da paleta, hex inválido, contraste 1.7:1, sombra contraditória,
   justificativa genérica) são falhas típicas de raciocínio raso.
2. **Gargalo #2 — âncoras**: "cores MEDIDAS base obrigatória" +
   `paleta_observada` + "refine, não substitua" prendem a proposta às cores da
   logo/fotos — por isso turquesa triplicado e darks redundantes.
3. **Gargalo #3 — schema sem enforcement**: exemplo textual induz cota
   (4-6 combos → `#ffffff`/`"transparente (foto)"` inventados); autoavaliação
   ≥8 sempre; nenhuma re-chamada em caso de falha.
4. **Validador**: útil mas só avisa; `SCENE_TRAP` com falsos positivos
   ("onda"/"oceano" como linguagem legítima); não cobre `direcoes_criativas`,
   sombras, UI, unidades, redundância cromática, coerência tipográfica.
5. **Preview tipográfico da UI não renderiza a fonte** (Google Fonts não
   carregado no Studio) — avaliação visual do usuário é feita às cegas.
6. **Visão**: todas as descrições caem no fallback NVIDIA
   `llama-3.2-90b-vision` (modelo EOL/anunciado como deprecated na NIM).

Snapshots preservados: V6 aprovado intacto; V7 rascunho intacto; prompts
v1/v2/v3 no código; rollback via `app_settings`.
