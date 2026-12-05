# User Prompt — estrutura e exemplo simulado

Construído por `intentUserPrompt(ctx)` — seleção de informação, não dump.
Fatos verificados e inferências de IA vêm ROTULADOS separadamente (§6).

## Campos aceitos (IntentContext)
marca, categoria, pedido, negocio_verificado, negocio_inferido, tom_voz,
tipografia, paleta, referencias[], memoria, direcao, formato, comTextos,
humanizacao.

## Exemplo simulado (contexto tipo Dumare — sem dados sensíveis)

```
MARCA: Quiosque Dumare — Quiosque de praia
NEGÓCIO (verificado): endereço: Praia do Julião
NEGÓCIO (inferido por IA — trate como hipótese, não fato): nicho=gastronomia litorânea público=banhistas e famílias posicionamento=experiência à beira-mar personalidade=calorosa e sofisticada
TOM DE VOZ: {"estilo":"acolhedor"}
PEDIDO DA PUBLICAÇÃO: conteúdo de marca — crie um post institucional
TIPOGRAFIA APROVADA: display: Cormorant Garamond 600 (serifada editorial); texto: Manrope 500 (geométrica limpa)
PALETA APROVADA: turquesa #0E6E6B (primária), dourado #D9A441 (destaque), areia #F2E9DC (fundo), marinho #16324F (texto)
REFERÊNCIAS VISUAIS QUE ACOMPANHAM O PEDIDO (chegam como imagens ao gerador):
REF1: foto real do estabelecimento [ambiente] — referência de ambiente, produtos e identidade (inspire-se, não copie)
REF2: foto real do estabelecimento [produto] — referência de ambiente, produtos e identidade (inspire-se, não copie)
JÁ FEITO RECENTEMENTE (não repita tema/ângulo/título): tema usado: pôr do sol à mesa
Textos na arte: permitidos — só o que a peça merece.
FORMATO DA PEÇA: portrait
```

## Estrutura da resposta (§8 — mínima, não-brief)

```json
{
  "image_prompt": "direção artística completa em prosa",
  "visible_text": ["textos exatos que aparecem na arte"],
  "caption": "legenda do post — infos comerciais cabem aqui",
  "hashtags": ["#tag"],
  "objetivo": "o que o post busca alcançar",
  "conceito": "conceito criativo em 1 frase",
  "racional": "por que essa direção, em 1 frase"
}
```

## Simulação de resposta produzida (exemplo ilustrativo, não gerado)

```json
{
  "image_prompt": "Peça institucional de quiosque de praia no litoral: uma mesa de madeira clara posta na areia ao entardecer, com um ceviche fresquinho e dois drinks coloridos no primeiro plano; ao fundo, o mar turquesa e a silhueta suave das pedras. A paleta da marca atravessa a cena naturalmente — o turquesa vive no mar e nos guardanapos de linho, o dourado na luz quente do fim de tarde. Sobre a imagem, tipografia serifada elegante (clima de Cormorant Garamond) para o título \"Comer bem à beira-mar\", e sans-serif leve para a assinatura \"Quiosque Dumare — Praia do Julião\" no rodapé. Sensação: convite calmo, fresco e desejável — o espectador deve sentir a brisa. Composição respirada, com espaço negativo no céu para o texto.",
  "visible_text": ["Comer bem à beira-mar", "Quiosque Dumare — Praia do Julião"],
  "caption": "Tem lugar em que a comida fica melhor porque o mar está ali do lado. Mesa posta, brisa, e aquele ceviche que você já conhece. Praia do Julião — te esperamos todo dia.",
  "hashtags": ["#praiadojuliao", "#quiosque", "#gastronomia", "#ilhabela"],
  "objetivo": "desejo de visita — posicionamento institucional",
  "conceito": "a experiência de comer bem onde o mar é cenário",
  "racional": "institucional pede atmosfera, não oferta — a cena vende o lugar"
}
```

## Bloco técnico acrescentado (intentTechBlock — gravado à parte)

```
CANVAS: 1080×1350 px, proporção 4:5 vertical.
Referências anexadas (4): 4 são fotografias reais do estabelecimento — referência de ambiente, produtos e identidade; preserve suas características essenciais, inspire-se sem copiar.
Textos publicitários: somente os textos exatos indicados na direção — ortografia perfeita em pt-BR.
Não desenhe logotipo — a marca oficial será aplicada depois como arquivo.
Peça publicitária final — nunca mockup, interface de app ou template. Fotografias e produtos reais mantêm suas cores.
```
