# Proposta técnica — Preservação determinística de referências protegidas no UCF

**Status:** PROPOSTA — não implementada. Aguardando aprovação. (§8 da diretriz UCF-V1.5)
**Contexto:** hoje `permiteIA:false` no UCF usa o canal `protegidasAoModelo`: a imagem vai ao modelo generativo **com instrução de preservação** e o resultado é uma *reconstrução* — não há pixel da foto original no output. Preservação determinística só existe na V4 (`composite`).

## Objetivo

Garantir, no motor UCF, que uma referência com `permiteIA:false` apareça **pixel-exata** na arte final — como a V4 já faz com a técnica `composite` — sem renunciar à qualidade do planner UCF.

## Estado atual (fatos)

- `planReferences` já classifica cada ref em `destino: "modelo" | "composite" | "descartada"` e produz `protectedIdx` — a infraestrutura de roteamento existe e é pura.
- Na V4, refs protegidas vão por `composite`: o modelo gera o "palco" e a foto original é composta como camada pixel-exata (`compositeLogoOnArt`/render final), com zona reservada pelo AD (`regiao_limpa`/`zona` no spec).
- No UCF, `protegidasAoModelo=true` redireciona TODAS as protegidas ao modelo com a instrução — porque o UCF não tem etapa de composição.

## Opções avaliadas

### Opção A — composite pós-UCF com zona reservada pelo planner (recomendada)

1. Planner continua intacto; `ucfParsed` já descreve layout — adicionar ao schema UCF um campo opcional `regiao_limpa` (x,y,w,h %) onde o planner DEIXA espaço livre para o produto real. Ele já decide composição — é uma saída a mais, não criatividade nova.
2. `genArtImage` gera a arte do "palco" **sem** as refs protegidas no payload (ou com elas apenas como guia de estilo, conforme teste A/B).
3. Compositor existente (mesma técnica da V4: sharp/ImageResponse) sobrepõe a foto original na `regiao_limpa` — fit `contain`, sem filtros → **pixel-exato garantido**.
4. Manifesto registra `destino:"composite"` + `regiao_usada`.

- Prós: determinístico; reusa técnica existente; planner quase intacto (1 campo opcional); mantém instrução criativa UCF.
- Contras: planner pode não reservar a zona (fallback: fallback para instrução-atual ou zona padrão calculada do spec); bordas/iluminação da foto podem destoar do fundo gerado.
- Risco criativo: **médio** — o modelo vê menos a foto (pode perder detalhes do produto na ambientação); mitigável mantendo a ref no payload COM instrução de estilo + composite por cima (o composite cobre o desenho errado).

### Opção B — arte em 2 passadas (gerar → editar com ref protegida)

`editArtImage` já existe: gera a arte UCF normal, depois uma segunda chamada de edição insere o produto real. 
- Prós: zero mudança de estrutura.
- Contras: **ainda não determinístico** (edição também redesenha) + dobra o custo de imagem. Reprovada como garantia.

### Opção C — híbrida A+B (premium)

Composite da foto em zona reservada + passada de "integração" (sombra/luz ambiente ao redor da foto, sem cobri-la) via edição limitada a máscara. Melhor acabamento, mais uma chamada paga — para tier avançado apenas.

## Recomendação

Opção A como padrão para `permiteIA:false` no UCF; Opção C opcional por tier. Implementação separada desta release — exige: campo novo no schema UCF, compositor reutilizado, testes de regressão visual com os benchmarks atuais (5 artes Dumare + 2 Vera) como baseline.

## Limitação permanece até aprovação

Enquanto não implementado, a documentação oficial continua: **UCF = preservação por instrução; V4 composite = preservação determinística.** Nenhuma arte UCF deve ser anunciada como tendo foto pixel-exata.
