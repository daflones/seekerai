# 25 — Modelos utilizados e custos

## Modelos efetivamente executados (CONFIRMADO — job.modelo + ws settings)

| Etapa | Solicitado (origem) | Executado | Capacidade visual |
|---|---|---|---|
| Classificação IG | VISION_MODELS[0] | gpt-4o-mini (cache cobriu — não rodou pago) | sim |
| Copywriting | `social_modelo_copy` ws | `anthropic/claude-sonnet-4.6` | texto só |
| Direção de arte | `social_modelo_ad` ws | `anthropic/claude-opus-4.8`, temp 0.4 | texto + digests (refs como descrição) |
| Geração imagem a1 | `openai/gpt-image-2.6-sunburst` | sunburst (`/api/v1/images`, quality high, 1:1) | input_references×5 |
| Edição a2/a3 | mesmo modelo | `editArtImage` sunburst | arte anterior como ref[0] |
| Avaliação a1/a2/a3 | `google/gemini-3.1-pro-preview` | gemini-3.1-pro (vision, arte + refs + typo/color digest) | sim |
| Layerize | vision | extraiu 4 textos + base | sim |

## Cadeia de fallback (código, não exercida)

- Texto: TEXT_MODEL `openai/gpt-4o-mini` — não usado (settings ws apontam modelos melhores).
- Visão: gpt-4o-mini → gemini-2.5-flash-lite → gemma free.
- Imagem premium: sunburst → gemini-3-pro-image → gemini-nano-banana-2.1 → gpt-5-image. Sunburst respondeu nas 3 → **nenhuma substituição silenciosa aconteceu**.
- Endpoint `/images` → chat/completions: não disparado.

## Custos

- **Total registrado:** `meta.custo_usd` = **US$0.3087** (acumulado por `addCost` a cada chamada — gen a1 + edit a2 + edit a3 + 3 reviews + layerize).
- Sem granularidade por etapa persistida — só o total (ESTIMATIVA interna por tabela de preços OR no código, não valor real cobrado).
- Copy + AD têm custo mas entram no mesmo acumulador.

## Chamadas potencialmente desnecessárias

- **a3** (edição detail): deteriorou a arte (4.55) — custo de uma edição + review desperdiçado.
- **3 reviews** com a rubrica errada — pagas e ainda distorcendo notas/decisões (a1 poderia ter passado se a régua fosse correta).
