# 02 — Por que esta geração funcionou (análise + comparativo)

## §2 — Fatores do resultado (evidências do meta/prompts persistidos)

### 1. A referência manual deu um assunto CONCRETO ao planner

A `refDescs` que o planner recebeu continha a **observação visual** da
foto (visionDescribe, ~200 tokens, executada antes do planner):

> "tiras de frango empanadas e fritas, servidas sobre uma tábua de
> madeira… quantidade generosa… espaço livre para tipografia"

Com assunto real + briefing ("valorizando o prato da imagem"), o planner
ancorou tudo no produto em vez de derivar para o tema recorrente
"frutos do mar à beira-mar" dos últimos posts. A headline
**"Para dividir. Ou não."** é específica desta cena — não serviria para
qualquer concorrente (teste do HEADLINE_DIRECTION).

### 2. A memória criativa direcionou a DIFERENÇA, não o tema

`MEMÓRIA CRIATIVA` listava 8 conceitos recentes (Endereço do Mar,
A Chegada, Linha d'água, Dois Metros…) + linguagens "editorial premium
cinematográfico" + o título usado "O mar serve a mesa". O planner
respondeu explicitamente:

> "Em vez do registro editorial-contemplativo recorrente da marca,
> aqui a energia é mais quente, próxima e apetitosa: a mão que alcança,
> o vapor, a textura crocante em primeiro plano."

Ou seja: a memória não forçou um tema — forçou **diferenciação de
energia/tratamento**. É o comportamento desenhado no §7.

### 3. Direção visual simples PORÉM articulada

`direcao_artistica` do planner especificou: dominância da foto, terço
superior respirando, escala display, UMA palavra em itálico dourado
(#EFB970), Manrope leve claro (#ECF3F9), UM filete turquesa (#00AC88)
de acento. Não é "foto + texto" — é hierarquia, contraste cromático e
regra de acento explícitos. O gerador executou exatamente isso.

### 4. §1 (dados comerciais como contexto) funcionou

`negocio_verificado` chegou rotulado "CONTEXTO, não conteúdo automático";
o pedido não citava localização → **a arte não tem endereço nem
assinatura** — só os 2 textos aprovados. A tag "Quiosque Dumare ·
Posto 3" da Mesa Compartilhada não se repetiu.

### 5. Guias de acabamento, não de conteúdo

2 refs da Creative Reference Library (principal + complementar) com
papel "guia artístico — emule o acabamento" + typo-spec ancorando a
aparência das letras. O resultado tem acabamento editorial sem copiar
layout — uso correto dos papéis.

### 6. Humanização "auto" bem resolvida

`humanizacao: auto` → o planner escolheu incluir a mão alcançando uma
isca + vapor + cerveja — elementos de desejo imediato coerentes com
"comida de boteco de praia". O gerador adicionou esses elementos **ao
redor** do produto, não sobre ele.

## §2 — Comparativo com benchmarks/gerações anteriores

| | SEEKERAI-1 (benchmark manual) | MESA COMPARTILHADA (UCF auto) | MARÉ DE SABOR (UCF, comparativo) | HORA DOURADA (V4 gen ×2) | **ESTA ARTE** |
|---|---|---|---|---|---|
| Assunto | foto IG da marca | foto IG da marca | foto IG da marca | foto IG da marca | **foto manual do usuário** |
| Conceito | prato da casa | ritual de dividir | travessa da maré | ritual da praia | petisco de beira-mar |
| Headline | produto específica | "O melhor do mar se divide" | "O mar serve a mesa" | genéricas da V4 | **"Para dividir. Ou não."** |
| Humanização | ambiente | pessoas dividindo | ausente | variável | mão + vapor + cerveja |
| Endereço na arte | sim (era pré-§1) | "Posto 3" (assinatura) | não | sim/var. | **não** |
| Acabamento | editorial | editorial | bloco gráfico sólido | V4 template-like | **editorial + foto dominante** |
| Refs ao modelo | 4 IG | 4 IG pinadas | 4 IG pinadas | pool V4 | **manual+spec+2 design** |
| Falha típica | — | nenhuma | tipografia esmagada por bloco | texto solto, mockup | **nenhuma** |

### Diferença estrutural que explica o salto

As gerações anteriores tinham **assunto genérico** (fotos do IG como
"inspiração de ambiente"): o planner inventava o prato, o gerador
inventava a comida — e o modelo desenhava tudo do zero, com resultados
variáveis. Aqui a foto manual virou **protagonista com instrução de
preservação**: o gerador reconstruiu fielmente o produto real e gastou
a criatividade no enquadramento, nos elementos narrativos (mão, vapor,
cerveja) e na tipografia. Papel certo para cada fonte:

- manual → o que É (produto real)
- typo-spec → como as letras PARECEM
- design lib → o NÍVEL de acabamento
- planner → o conceito e os textos

### Sobre os nomes não localizados

"Mesa de Baía" e "Frescor de Primeira Hora" **não constam** em
social_posts (120), social_lab_runs nem evidence/. Foram tratadas como
nomes informais — a comparação usou os registros reais disponíveis.

## §3 — Fidelidade à referência manual

Comparação visual direta REF-MANUAL-ORIGINAL.png × ARTE-FINAL.png:

**Preservado (fiel):**
- Produto: tiras de frango empanado — formato, cor dourada, textura
  crocante, empanamento irregular reconhecível;
- Apresentação: tábua de madeira rústica com entalhe em espiral, papel
  branco sob a porção, fritas ao fundo, bouquet verde;
- Quantidade aparente equivalente (porção generosa);
- Paleta quente do produto mantida ("fotografias e produtos reais
  mantêm suas cores").

**Reconstruído (não copia de pixel):**
- A arte é uma **reconstrução** da cena pelo modelo — a foto literal
  não está colada; o entalhe da tábua é similar mas simplificado;
  as tiras estão ligeiramente mais uniformes.

**Adicionado pela IA (permitido pela direção):**
- Mão humana segurando uma isca (intenção do planner: "a mão que
  alcança") — invasão no assunto, mas fiel ao produto;
- Vapor, copo de cerveja, fundo teal desfocado (da paleta #00737E);
- Tipografia + filete turquesa no terço superior.

**Descaracterizações relevantes: nenhuma.** O produto continua
reconhecivelmente o mesmo prato; nada indica um produto diferente do
real. Ressalva honesta: como é reconstrução, detalhes finos da marca/
embalagem/receita podem variar — para embalagem rotulada ou produto
patenteado isso seria risco; para prato de comida, é enriquecimento.

**Prioridade confirmada:** REF1 foi provider_idx 0, papel "assunto",
e o planner a citou como dominância da composição — IG nem chegou a
ser consultado (input desativado), e nada substituiu a ref manual.

## §4 — Auditoria das referências (comportamento EFETIVO)

| Pergunta | Resposta (evidência) |
|---|---|
| Refs profissionais habilitadas? | **Sim** — `social_reflib:"1"`, max 2 (workspace) |
| Quais foram selecionadas? | `design-lib/Imagem do ChatGPT …19_56_35-3.png` (principal) + `mar-a-mesa-ao-por-do-sol-1-.png` (complementar) — motivo: nicho + tipo de conteúdo + anti-repetição |
| Instagram desativado? | **Sim** — `ig_refs:false` no job input; manifest sem nenhuma entrada IG (nem descartada) |
| Outras fontes? | typo-spec (social_typo_specimens:"1") — 2ª posição |
| Ordem/função | manual(assunto) → spec → design_principal → design_complementar (provider_idx 0–3) |
| Planner viu imagens? | **Não** — recebeu descrições textuais (refDescs) + observação visual da REF1 (visionDescribe prévio). Planner é modelo de texto |
| Gerador recebeu todas? | **Sim** — 4 URLs em input_references (meta.refs_enviadas) |

## Princípios universais observados (não específicos de restaurante)

1. Assunto real + preservação → qualidade fotográfica previsível;
2. Memória criativa → diferenciação de energia, não repetição;
3. Papéis de referência separados (conteúdo × letras × acabamento);
4. Dados comerciais como contexto → sem endereço/assinatura automática;
5. Direção visual articulada (1 acento, 1 destaque, densidade) →
   sofisticação sem excesso.
